use std::{
    collections::HashMap,
    fs::{self, File},
    io::{BufReader, Read},
    path::{Path, PathBuf},
    sync::Mutex,
};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use exif::{Error as ExifError, In, Reader as ExifReader, Tag, Value as ExifValue};
use osint_storage::osin::{
    generate_project_key, read_attachment, read_inline_key_from_file, read_osin, store_attachment,
    validate_payload, write_osin, AttachmentRef, MAX_ATTACHMENT_BYTES, StorageError,
};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;
use uuid::Uuid;
use zeroize::Zeroizing;

const MAX_PHOTO_ANALYSIS_BYTES: u64 = 50 * 1024 * 1024;

#[derive(serde::Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct PhotoMetadata {
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub datetime_original: Option<String>,
    pub datetime_digitized: Option<String>,
    pub software: Option<String>,
    pub artist: Option<String>,
    pub copyright: Option<String>,
    pub orientation: Option<String>,
    pub exposure_time: Option<String>,
    pub f_number: Option<String>,
    pub iso: Option<u32>,
    pub focal_length: Option<String>,
    pub flash: Option<String>,
    pub image_width: Option<u32>,
    pub image_height: Option<u32>,
    pub gps_latitude: Option<f64>,
    pub gps_longitude: Option<f64>,
    pub gps_altitude: Option<f64>,
    pub gps_timestamp: Option<String>,
    pub gps_direction: Option<f64>,
    pub extra_tags: Vec<PhotoTag>,
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PhotoTag {
    pub group: String,
    pub name: String,
    pub value: String,
}

#[tauri::command]
pub fn extract_photo_metadata(
    app: AppHandle,
    attachment_id: String,
    sha256: String,
    name: String,
    mime_type: String,
) -> Result<PhotoMetadata, String> {
    let id = Uuid::parse_str(&attachment_id)
        .map_err(|_| "Некорректный идентификатор вложения".to_owned())?;
    if sha256.len() != 64 || !sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Некорректная контрольная сумма вложения".to_owned());
    }
    if !mime_type.starts_with("image/") {
        return Err("Файл не является изображением".to_owned());
    }

    let path = app_data_dir(&app)?.join("attachments").join(id.to_string());
    let metadata =
        fs::metadata(&path).map_err(|_| "Не удалось открыть файл изображения".to_owned())?;
    if metadata.len() > MAX_PHOTO_ANALYSIS_BYTES {
        return Err("Файл слишком большой для анализа метаданных".to_owned());
    }
    if metadata.len() == 0 {
        return Err("Файл изображения пуст".to_owned());
    }

    let mut hash_file =
        File::open(&path).map_err(|_| "Не удалось прочитать файл изображения".to_owned())?;
    let mut hasher = Sha256::new();
    let mut chunk = [0u8; 8192];
    loop {
        let count = hash_file
            .read(&mut chunk)
            .map_err(|_| "Не удалось проверить вложение".to_owned())?;
        if count == 0 {
            break;
        }
        hasher.update(&chunk[..count]);
    }
    if hex::encode(hasher.finalize()) != sha256.to_ascii_lowercase() {
        return Err("Вложение повреждено или изменено".to_owned());
    }

    let result = read_photo_metadata_file(&path, &name);
    if result.as_ref().is_ok_and(photo_metadata_is_empty) {
        eprintln!(
            "extract_photo_metadata: empty result for attachment {}",
            attachment_id
        );
    }
    result
}

fn photo_metadata_is_empty(metadata: &PhotoMetadata) -> bool {
    metadata.camera_make.is_none()
        && metadata.camera_model.is_none()
        && metadata.lens_model.is_none()
        && metadata.datetime_original.is_none()
        && metadata.datetime_digitized.is_none()
        && metadata.software.is_none()
        && metadata.artist.is_none()
        && metadata.copyright.is_none()
        && metadata.orientation.is_none()
        && metadata.exposure_time.is_none()
        && metadata.f_number.is_none()
        && metadata.iso.is_none()
        && metadata.focal_length.is_none()
        && metadata.flash.is_none()
        && metadata.image_width.is_none()
        && metadata.image_height.is_none()
        && metadata.gps_latitude.is_none()
        && metadata.gps_longitude.is_none()
        && metadata.gps_altitude.is_none()
        && metadata.gps_timestamp.is_none()
        && metadata.gps_direction.is_none()
        && metadata.extra_tags.is_empty()
}

#[tauri::command]
pub fn open_map_coordinates(app: AppHandle, latitude: f64, longitude: f64) -> Result<(), String> {
    if !latitude.is_finite()
        || !(-90.0..=90.0).contains(&latitude)
        || !longitude.is_finite()
        || !(-180.0..=180.0).contains(&longitude)
    {
        return Err("Координаты вне допустимого диапазона".to_owned());
    }
    let mut url = Url::parse("https://www.openstreetmap.org/")
        .map_err(|_| "Не удалось сформировать ссылку на карту".to_owned())?;
    url.query_pairs_mut()
        .append_pair("mlat", &latitude.to_string())
        .append_pair("mlon", &longitude.to_string());
    url.set_fragment(Some(&format!("map=15/{latitude}/{longitude}")));
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| "Не удалось открыть карту в браузере".to_owned())
}

#[derive(PartialEq, Eq)]
enum PhotoContainer {
    Jpeg,
    Tiff,
    Png,
}

fn read_photo_metadata_file(path: &Path, name: &str) -> Result<PhotoMetadata, String> {
    let metadata =
        fs::metadata(path).map_err(|_| "Не удалось открыть файл изображения".to_owned())?;
    if metadata.len() > MAX_PHOTO_ANALYSIS_BYTES {
        return Err("Файл слишком большой для анализа метаданных".to_owned());
    }
    let mut signature_file =
        File::open(path).map_err(|_| "Не удалось прочитать файл изображения".to_owned())?;
    let mut signature = [0u8; 12];
    let signature_len = signature_file
        .read(&mut signature)
        .map_err(|_| "Не удалось прочитать файл изображения".to_owned())?;
    let kind = detect_photo_container(&signature[..signature_len], name)?;
    if kind == PhotoContainer::Png {
        return Ok(PhotoMetadata::default());
    }
    let file = File::open(path).map_err(|_| "Не удалось прочитать файл изображения".to_owned())?;
    let mut reader = BufReader::new(file);
    let exif = match ExifReader::new().read_from_container(&mut reader) {
        Ok(exif) => exif,
        Err(ExifError::NotFound(_)) => return Ok(PhotoMetadata::default()),
        Err(error) => return Err(format!("Не удалось прочитать EXIF: {error}")),
    };
    Ok(parse_photo_metadata(&exif))
}

fn detect_photo_container(signature: &[u8], name: &str) -> Result<PhotoContainer, String> {
    let ext = name
        .rsplit_once('.')
        .map(|(_, ext)| ext.to_ascii_lowercase())
        .unwrap_or_default();
    let jpeg = signature.starts_with(&[0xff, 0xd8, 0xff]);
    let tiff = signature.starts_with(b"II*\0") || signature.starts_with(b"MM\0*");
    let png = signature.starts_with(b"\x89PNG\r\n\x1a\n");
    let is_bmff = signature.len() >= 12 && &signature[4..8] == b"ftyp";
    let is_heif = is_bmff
        && [b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1"]
            .iter()
            .any(|brand| signature[8..12] == brand[..]);
    if is_heif || matches!(ext.as_str(), "heic" | "heif" | "heics" | "heifs") {
        return Err("Контейнер HEIC/HEIF не поддерживается".to_owned());
    }
    if jpeg && matches!(ext.as_str(), "jpg" | "jpeg") {
        return Ok(PhotoContainer::Jpeg);
    }
    if tiff && matches!(ext.as_str(), "tif" | "tiff") {
        return Ok(PhotoContainer::Tiff);
    }
    if png && ext == "png" {
        return Ok(PhotoContainer::Png);
    }
    Err(
        "Формат изображения не поддерживается или сигнатура файла не совпадает с расширением"
            .to_owned(),
    )
}

fn field_string(exif: &exif::Exif, tag: Tag, ifd: In) -> Option<String> {
    let field = exif.get_field(tag, ifd)?;
    let value = match &field.value {
        ExifValue::Ascii(values) => values
            .first()
            .map(|bytes| String::from_utf8_lossy(bytes).trim().to_owned())?,
        _ => field.display_value().with_unit(exif).to_string(),
    };
    (!value.is_empty()).then_some(value)
}

fn field_uint(exif: &exif::Exif, tag: Tag, ifd: In) -> Option<u32> {
    exif.get_field(tag, ifd)?.value.get_uint(0)
}

fn field_rational(exif: &exif::Exif, tag: Tag, ifd: In) -> Option<f64> {
    let field = exif.get_field(tag, ifd)?;
    match &field.value {
        ExifValue::Rational(values) => values.first().map(|value| value.to_f64()),
        _ => None,
    }
}

fn parse_gps_coord(value: &ExifValue, reference: Option<&ExifValue>) -> Option<f64> {
    let degrees = match value {
        ExifValue::Rational(parts) if parts.len() >= 3 => {
            parts[0].to_f64() + parts[1].to_f64() / 60.0 + parts[2].to_f64() / 3600.0
        }
        _ => return None,
    };
    if !degrees.is_finite() {
        return None;
    }
    let reference = reference.and_then(exif_value_ascii)?.to_ascii_uppercase();
    let sign = match reference.as_str() {
        "S" | "W" => -1.0,
        "N" | "E" => 1.0,
        _ => return None,
    };
    Some(degrees * sign)
}

fn parse_gps_altitude(value: &ExifValue, reference: Option<&ExifValue>) -> Option<f64> {
    let altitude = match value {
        ExifValue::Rational(parts) => parts.first()?.to_f64(),
        _ => return None,
    };
    if !altitude.is_finite() {
        return None;
    }
    let below_sea_level = reference.and_then(|value| value.get_uint(0)) == Some(1);
    Some(if below_sea_level { -altitude } else { altitude })
}

fn exif_value_ascii(value: &ExifValue) -> Option<&str> {
    match value {
        ExifValue::Ascii(values) => values
            .first()
            .and_then(|bytes| std::str::from_utf8(bytes).ok())
            .map(str::trim),
        _ => None,
    }
}

fn parse_photo_metadata(exif: &exif::Exif) -> PhotoMetadata {
    let primary = In::PRIMARY;
    let gps = In::PRIMARY;
    let gps_latitude = exif.get_field(Tag::GPSLatitude, gps).and_then(|field| {
        parse_gps_coord(
            &field.value,
            exif.get_field(Tag::GPSLatitudeRef, gps).map(|f| &f.value),
        )
    });
    let gps_longitude = exif.get_field(Tag::GPSLongitude, gps).and_then(|field| {
        parse_gps_coord(
            &field.value,
            exif.get_field(Tag::GPSLongitudeRef, gps).map(|f| &f.value),
        )
    });
    let gps_altitude = exif.get_field(Tag::GPSAltitude, gps).and_then(|field| {
        parse_gps_altitude(
            &field.value,
            exif.get_field(Tag::GPSAltitudeRef, gps).map(|f| &f.value),
        )
    });
    let gps_direction = field_rational(exif, Tag::GPSImgDirection, gps);
    let gps_timestamp = field_string(exif, Tag::GPSDateStamp, gps)
        .zip(field_string(exif, Tag::GPSTimeStamp, gps))
        .map(|(date, time)| format!("{date} {time}"))
        .or_else(|| field_string(exif, Tag::GPSDateStamp, gps))
        .or_else(|| field_string(exif, Tag::GPSTimeStamp, gps));

    let parsed_tags = [
        Tag::Make,
        Tag::Model,
        Tag::LensModel,
        Tag::DateTimeOriginal,
        Tag::DateTimeDigitized,
        Tag::Software,
        Tag::Artist,
        Tag::Copyright,
        Tag::Orientation,
        Tag::ExposureTime,
        Tag::FNumber,
        Tag::PhotographicSensitivity,
        Tag::ISOSpeed,
        Tag::FocalLength,
        Tag::Flash,
        Tag::PixelXDimension,
        Tag::PixelYDimension,
        Tag::ImageWidth,
        Tag::ImageLength,
        Tag::GPSLatitudeRef,
        Tag::GPSLatitude,
        Tag::GPSLongitudeRef,
        Tag::GPSLongitude,
        Tag::GPSAltitudeRef,
        Tag::GPSAltitude,
        Tag::GPSDateStamp,
        Tag::GPSTimeStamp,
        Tag::GPSImgDirection,
    ];
    let mut extra_tags: Vec<PhotoTag> = exif
        .fields()
        .filter(|field| !parsed_tags.contains(&field.tag))
        .map(|field| {
            let group = if field.ifd_num.index() == In::THUMBNAIL.index() {
                "IFD1"
            } else {
                match format!("{:?}", field.tag.context())
                    .to_ascii_lowercase()
                    .as_str()
                {
                    "exif" => "EXIF",
                    "gps" => "GPS",
                    "interop" | "interoperability" => "Interop",
                    _ => "IFD0",
                }
            };
            PhotoTag {
                group: group.to_owned(),
                name: field.tag.to_string(),
                value: field.display_value().with_unit(exif).to_string(),
            }
        })
        .collect();
    extra_tags.sort_by(|left, right| {
        left.name
            .cmp(&right.name)
            .then(left.group.cmp(&right.group))
    });

    PhotoMetadata {
        camera_make: field_string(exif, Tag::Make, primary),
        camera_model: field_string(exif, Tag::Model, primary),
        lens_model: field_string(exif, Tag::LensModel, primary),
        datetime_original: field_string(exif, Tag::DateTimeOriginal, primary),
        datetime_digitized: field_string(exif, Tag::DateTimeDigitized, primary),
        software: field_string(exif, Tag::Software, primary),
        artist: field_string(exif, Tag::Artist, primary),
        copyright: field_string(exif, Tag::Copyright, primary),
        orientation: field_string(exif, Tag::Orientation, primary),
        exposure_time: field_string(exif, Tag::ExposureTime, primary),
        f_number: field_string(exif, Tag::FNumber, primary),
        iso: field_uint(exif, Tag::PhotographicSensitivity, primary)
            .or_else(|| field_uint(exif, Tag::ISOSpeed, primary)),
        focal_length: field_string(exif, Tag::FocalLength, primary),
        flash: field_string(exif, Tag::Flash, primary),
        image_width: field_uint(exif, Tag::PixelXDimension, primary)
            .or_else(|| field_uint(exif, Tag::ImageWidth, primary)),
        image_height: field_uint(exif, Tag::PixelYDimension, primary)
            .or_else(|| field_uint(exif, Tag::ImageLength, primary)),
        gps_latitude,
        gps_longitude,
        gps_altitude,
        gps_timestamp,
        gps_direction,
        extra_tags,
    }
}

#[derive(Default)]
pub struct StorageState {
    file_handles: Mutex<HashMap<String, PathBuf>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedOsin {
    pub payload: Value,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedOsin {
    pub file_token: String,
    pub file_name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedOsin {
    pub file_token: String,
    pub file_name: String,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map_err(|_| "Ошибка локального хранилища".to_owned())
}

fn file_token(path: PathBuf, state: &StorageState) -> Result<String, String> {
    let mut handles = state
        .file_handles
        .lock()
        .map_err(|_| "Ошибка хранилища".to_owned())?;
    if handles.len() >= 1000 {
        handles.clear();
    }
    let token = Uuid::new_v4().to_string();
    handles.insert(token.clone(), path);
    Ok(token)
}

fn selected_path(path: tauri_plugin_dialog::FilePath) -> Result<PathBuf, String> {
    path.into_path()
        .map_err(|_| "Не удалось получить выбранный путь".to_owned())
}

fn error_invalid_format() -> String {
    "Файл не является проектом OSINT Graph Studio или создан в несовместимой версии.".to_owned()
}

fn error_tampered() -> String {
    "Файл повреждён или был изменён. Открытие невозможно.".to_owned()
}

fn error_io() -> String {
    "Не удалось прочитать файл.".to_owned()
}

fn map_storage_error(err: StorageError) -> String {
    match err {
        StorageError::Tampered => error_tampered(),
        StorageError::InvalidFormat => error_invalid_format(),
        StorageError::Io => error_io(),
        _ => error_invalid_format(),
    }
}

fn embed_attachment_data(app: &AppHandle, payload: &mut Value) -> Result<(), String> {
    validate_payload(payload, false).map_err(|_| error_invalid_format())?;
    let root = app_data_dir(app)?;
    let nodes = payload
        .get_mut("nodes")
        .and_then(Value::as_array_mut)
        .ok_or_else(error_invalid_format)?;
    for node in nodes {
        let Some(attachment) = node.get_mut("attachment") else {
            continue;
        };
        let id = attachment
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(error_invalid_format)?
            .to_owned();
        let hash = attachment
            .get("sha256")
            .and_then(Value::as_str)
            .ok_or_else(error_invalid_format)?
            .to_owned();
        let bytes = Zeroizing::new(
            read_attachment(&root, &id, &hash).map_err(|_| error_invalid_format())?,
        );
        let encoded = BASE64.encode(bytes.as_slice());
        attachment
            .as_object_mut()
            .ok_or_else(error_invalid_format)?
            .insert("data".to_owned(), Value::String(encoded));
    }
    validate_payload(payload, true).map_err(|_| error_invalid_format())?;
    Ok(())
}

fn materialize_attachments(app: &AppHandle, payload: &mut Value) -> Result<(), String> {
    validate_payload(payload, true).map_err(|_| error_invalid_format())?;
    let root = app_data_dir(app)?;
    let nodes = payload
        .get_mut("nodes")
        .and_then(Value::as_array_mut)
        .ok_or_else(error_invalid_format)?;
    for node in nodes {
        let Some(attachment) = node.get_mut("attachment") else {
            continue;
        };
        let object = attachment
            .as_object_mut()
            .ok_or_else(error_invalid_format)?;
        let name = object
            .get("name")
            .and_then(Value::as_str)
            .ok_or_else(error_invalid_format)?
            .to_owned();
        let mime = object
            .get("mimeType")
            .and_then(Value::as_str)
            .ok_or_else(error_invalid_format)?
            .to_owned();
        let encoded = object
            .get("data")
            .and_then(Value::as_str)
            .ok_or_else(error_invalid_format)?;
        let bytes = Zeroizing::new(
            BASE64
                .decode(encoded)
                .map_err(|_| error_invalid_format())?,
        );
        if bytes.len() > MAX_ATTACHMENT_BYTES {
            return Err(error_invalid_format());
        }
        let stored = store_attachment(&root, &name, &mime, bytes.as_slice())
            .map_err(map_storage_error)?;
        *attachment = serde_json::to_value(stored).map_err(|_| error_invalid_format())?;
    }
    validate_payload(payload, false).map_err(|_| error_invalid_format())
}

#[tauri::command]
pub async fn save_osin_dialog(
    app: AppHandle,
    state: State<'_, StorageState>,
    mut payload: Value,
    default_name: String,
) -> Result<Option<SavedOsin>, String> {
    let key = generate_project_key();
    embed_attachment_data(&app, &mut payload)?;
    let suggested = safe_osin_name(&default_name);
    let selected = app
        .dialog()
        .file()
        .add_filter("OSINT Graph", &["osin"])
        .set_file_name(&suggested)
        .blocking_save_file();
    let Some(selected) = selected else {
        return Ok(None);
    };
    let path = selected_path(selected)?;
    write_osin(&path, &payload, &key).map_err(map_storage_error)?;
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("graph.osin")
        .to_owned();
    let token = file_token(path, &state)?;
    Ok(Some(SavedOsin {
        file_token: token,
        file_name,
    }))
}

#[tauri::command]
pub async fn save_osin(
    app: AppHandle,
    state: State<'_, StorageState>,
    file_token: String,
    mut payload: Value,
) -> Result<(), String> {
    embed_attachment_data(&app, &mut payload)?;
    let path = state
        .file_handles
        .lock()
        .map_err(|_| "Ошибка хранилища".to_owned())?
        .get(&file_token)
        .cloned()
        .ok_or_else(|| "Снова выберите файл для сохранения".to_owned())?;
    let key = read_inline_key_from_file(&path).map_err(map_storage_error)?;
    write_osin(&path, &payload, &key).map_err(map_storage_error)
}

#[tauri::command]
pub async fn pick_osin_file(
    app: AppHandle,
    state: State<'_, StorageState>,
) -> Result<Option<PickedOsin>, String> {
    let selected = app
        .dialog()
        .file()
        .add_filter("OSINT Graph", &["osin"])
        .blocking_pick_file();
    let Some(selected) = selected else {
        return Ok(None);
    };
    let path = selected_path(selected)?;
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("graph.osin")
        .to_owned();
    let token = file_token(path, &state)?;
    Ok(Some(PickedOsin {
        file_token: token,
        file_name,
    }))
}

#[tauri::command]
pub async fn open_osin(
    app: AppHandle,
    state: State<'_, StorageState>,
    file_token: String,
) -> Result<OpenedOsin, String> {
    let path = state
        .file_handles
        .lock()
        .map_err(|_| "Ошибка хранилища".to_owned())?
        .get(&file_token)
        .cloned()
        .ok_or_else(|| "Снова выберите файл для открытия".to_owned())?;
    let key = read_inline_key_from_file(&path).map_err(map_storage_error)?;
    let mut payload = read_osin(&path, &key).map_err(map_storage_error)?;
    materialize_attachments(&app, &mut payload)?;
    Ok(OpenedOsin { payload })
}

#[tauri::command]
pub async fn import_attachment(app: AppHandle) -> Result<Option<AttachmentRef>, String> {
    let selected = app.dialog().file().blocking_pick_file();
    let Some(selected) = selected else {
        return Ok(None);
    };
    let path = selected_path(selected)?;
    let metadata = fs::metadata(&path).map_err(|_| "Не удалось прочитать файл".to_owned())?;
    if metadata.len() == 0 || metadata.len() > MAX_ATTACHMENT_BYTES as u64 {
        return Err("Размер вложения должен быть от 1 байта до 25 МБ".to_owned());
    }
    let bytes =
        Zeroizing::new(fs::read(&path).map_err(|_| "Не удалось прочитать файл".to_owned())?);
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("attachment")
        .to_owned();
    let mime = mime_from_name(&name);
    let attachment = store_attachment(&app_data_dir(&app)?, &name, &mime, bytes.as_slice())
        .map_err(|_| "Не удалось сохранить вложение".to_owned())?;
    Ok(Some(attachment))
}

#[tauri::command]
pub async fn store_attachment_data(
    app: AppHandle,
    name: String,
    mime_type: String,
    data: String,
) -> Result<AttachmentRef, String> {
    if data.len() > MAX_ATTACHMENT_BYTES * 4 / 3 + 8 {
        return Err("Размер вложения превышает 25 МБ".to_owned());
    }
    let bytes = Zeroizing::new(
        BASE64
            .decode(data)
            .map_err(|_| "Некорректные данные вложения".to_owned())?,
    );
    store_attachment(&app_data_dir(&app)?, &name, &mime_type, bytes.as_slice())
        .map_err(|_| "Не удалось сохранить вложение".to_owned())
}

#[tauri::command]
pub async fn read_attachment_data(
    app: AppHandle,
    attachment_id: String,
    sha256: String,
) -> Result<String, String> {
    let bytes = Zeroizing::new(
        read_attachment(&app_data_dir(&app)?, &attachment_id, &sha256)
            .map_err(|_| "Вложение не найдено или повреждено".to_owned())?,
    );
    Ok(BASE64.encode(bytes.as_slice()))
}

#[tauri::command]
pub async fn export_attachment_dialog(
    app: AppHandle,
    attachment_id: String,
    sha256: String,
    name: String,
) -> Result<bool, String> {
    let bytes = Zeroizing::new(
        read_attachment(&app_data_dir(&app)?, &attachment_id, &sha256)
            .map_err(|_| "Вложение не найдено или повреждено".to_owned())?,
    );
    let selected = app
        .dialog()
        .file()
        .set_file_name(safe_file_name(&name))
        .blocking_save_file();
    let Some(selected) = selected else {
        return Ok(false);
    };
    fs::write(selected_path(selected)?, bytes.as_slice())
        .map_err(|_| "Не удалось сохранить вложение".to_owned())?;
    Ok(true)
}

#[tauri::command]
pub async fn save_export_dialog(
    app: AppHandle,
    file_name: String,
    extension: String,
    data: Vec<u8>,
) -> Result<Option<String>, String> {
    if data.len() > 100 * 1024 * 1024 {
        return Err("Экспортируемый файл слишком большой".to_owned());
    }
    let (label, ext) =
        export_filter(&extension).ok_or_else(|| "Неподдерживаемый формат экспорта".to_owned())?;
    let selected = app
        .dialog()
        .file()
        .add_filter(label, &[ext])
        .set_file_name(safe_file_name(&file_name))
        .blocking_save_file();
    let Some(selected) = selected else {
        return Ok(None);
    };
    let path = selected_path(selected)?;
    fs::write(&path, data).map_err(|_| "Не удалось сохранить экспорт".to_owned())?;
    Ok(Some(
        path.file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("export")
            .to_owned(),
    ))
}

#[tauri::command]
pub async fn window_minimize(app: AppHandle) -> Result<(), String> {
    app.get_webview_window("main")
        .ok_or_else(|| "Окно недоступно".to_owned())?
        .minimize()
        .map_err(|_| "Не удалось свернуть окно".to_owned())
}

#[tauri::command]
pub async fn window_toggle_maximize(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Окно недоступно".to_owned())?;
    if window
        .is_maximized()
        .map_err(|_| "Не удалось получить состояние окна".to_owned())?
    {
        window
            .unmaximize()
            .map_err(|_| "Не удалось восстановить окно".to_owned())
    } else {
        window
            .maximize()
            .map_err(|_| "Не удалось развернуть окно".to_owned())
    }
}

#[tauri::command]
pub async fn window_close(app: AppHandle) -> Result<(), String> {
    app.get_webview_window("main")
        .ok_or_else(|| "Окно недоступно".to_owned())?
        .close()
        .map_err(|_| "Не удалось закрыть окно".to_owned())
}

fn export_filter(extension: &str) -> Option<(&'static str, &'static str)> {
    match extension {
        "png" => Some(("PNG image", "png")),
        "svg" => Some(("SVG image", "svg")),
        "pdf" => Some(("PDF document", "pdf")),
        "graphml" => Some(("GraphML", "graphml")),
        _ => None,
    }
}

fn safe_osin_name(name: &str) -> String {
    let base = safe_file_name(name);
    if base.to_ascii_lowercase().ends_with(".osin") {
        base
    } else {
        format!("{base}.osin")
    }
}

fn safe_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    let cleaned = cleaned.trim();
    if cleaned.is_empty() {
        "untitled".to_owned()
    } else {
        cleaned.chars().take(180).collect()
    }
}

fn mime_from_name(name: &str) -> String {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "tif" | "tiff" => "image/tiff",
        "png" => "image/png",
        "heic" | "heics" => "image/heic",
        "heif" | "heifs" => "image/heif",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "txt" | "log" => "text/plain",
        "md" => "text/markdown",
        "json" => "application/json",
        "csv" => "text/csv",
        "xml" => "text/xml",
        _ => "application/octet-stream",
    }
    .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_path(extension: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|value| value.as_nanos())
            .unwrap_or(0);
        std::env::temp_dir().join(format!("osint-exif-test-{nonce}.{extension}"))
    }

    fn tiff_entry(output: &mut Vec<u8>, tag: u16, kind: u16, count: u32, value: u32) {
        output.extend_from_slice(&tag.to_le_bytes());
        output.extend_from_slice(&kind.to_le_bytes());
        output.extend_from_slice(&count.to_le_bytes());
        output.extend_from_slice(&value.to_le_bytes());
    }

    fn append_rational(output: &mut Vec<u8>, numerator: u32, denominator: u32) {
        output.extend_from_slice(&numerator.to_le_bytes());
        output.extend_from_slice(&denominator.to_le_bytes());
    }

    fn jpeg_with_exif() -> Vec<u8> {
        let mut tiff = b"II*\0\x08\0\0\0".to_vec();
        tiff.extend_from_slice(&3u16.to_le_bytes());
        tiff_entry(&mut tiff, 0x010f, 2, 6, 50);
        tiff_entry(&mut tiff, 0x0110, 2, 6, 56);
        tiff_entry(&mut tiff, 0x8825, 4, 1, 62);
        tiff.extend_from_slice(&0u32.to_le_bytes());
        tiff.extend_from_slice(b"Canon\0EOS M\0");

        let gps_offset = tiff.len() as u32;
        tiff.extend_from_slice(&4u16.to_le_bytes());
        tiff_entry(&mut tiff, 0x0001, 2, 2, u32::from_le_bytes(*b"S\0\0\0"));
        tiff_entry(&mut tiff, 0x0002, 5, 3, gps_offset + 54);
        tiff_entry(&mut tiff, 0x0003, 2, 2, u32::from_le_bytes(*b"W\0\0\0"));
        tiff_entry(&mut tiff, 0x0004, 5, 3, gps_offset + 78);
        tiff.extend_from_slice(&0u32.to_le_bytes());
        append_rational(&mut tiff, 12, 1);
        append_rational(&mut tiff, 34, 1);
        append_rational(&mut tiff, 56, 1);
        append_rational(&mut tiff, 98, 1);
        append_rational(&mut tiff, 7, 1);
        append_rational(&mut tiff, 6, 1);

        let mut exif_payload = b"Exif\0\0".to_vec();
        exif_payload.extend_from_slice(&tiff);
        let segment_len = (exif_payload.len() + 2) as u16;
        let mut jpeg = vec![0xff, 0xd8, 0xff, 0xe1];
        jpeg.extend_from_slice(&segment_len.to_be_bytes());
        jpeg.extend_from_slice(&exif_payload);
        jpeg.extend_from_slice(&[0xff, 0xd9]);
        jpeg
    }

    fn write_temp_image(extension: &str, bytes: &[u8]) -> PathBuf {
        let path = test_path(extension);
        fs::write(&path, bytes).expect("write temporary test image");
        path
    }

    #[test]
    fn filenames_are_leaf_names_and_extensions_are_stable() {
        assert_eq!(safe_file_name("..\\secret/graph"), "..secretgraph");
        assert_eq!(safe_osin_name("case.osin"), "case.osin");
        assert_eq!(safe_osin_name("case"), "case.osin");
        assert_eq!(mime_from_name("camera.tiff"), "image/tiff");
        assert_eq!(mime_from_name("camera.heic"), "image/heic");
    }

    #[test]
    fn export_format_allowlist_rejects_unknown_extensions() {
        assert_eq!(export_filter("exe"), None);
        assert_eq!(export_filter("html"), None);
        assert_eq!(export_filter("png"), Some(("PNG image", "png")));
    }

    #[test]
    fn parses_generated_jpeg_exif_and_south_west_gps_signs() {
        let path = write_temp_image("jpg", &jpeg_with_exif());
        let result = read_photo_metadata_file(&path, "fixture.jpg").expect("parse EXIF fixture");
        assert_eq!(result.camera_make.as_deref(), Some("Canon"));
        assert_eq!(result.camera_model.as_deref(), Some("EOS M"));
        assert!((result.gps_latitude.unwrap_or_default() - (-12.582_222_222_2)).abs() < 0.000_001);
        assert!((result.gps_longitude.unwrap_or_default() - (-98.118_333_333_3)).abs() < 0.000_001);
        let _ = fs::remove_file(path);
    }

    #[test]
    fn jpeg_without_exif_returns_empty_metadata() {
        let path = write_temp_image("jpg", &[0xff, 0xd8, 0xff, 0xd9]);
        let result =
            read_photo_metadata_file(&path, "plain.jpg").expect("JPEG without EXIF is valid");
        assert!(result.camera_make.is_none());
        assert!(result.extra_tags.is_empty());
        let _ = fs::remove_file(path);
    }

    #[test]
    fn nonexistent_image_path_returns_error() {
        let result = read_photo_metadata_file(&test_path("jpg"), "missing.jpg");
        assert!(result.is_err());
    }

    #[test]
    fn text_file_is_rejected_as_non_image() {
        let path = write_temp_image("txt", b"not an image");
        assert!(read_photo_metadata_file(&path, "notes.txt").is_err());
        let _ = fs::remove_file(path);
    }

    #[test]
    fn png_is_supported_but_returns_no_exif_and_heif_is_rejected() {
        let png = write_temp_image("png", b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR");
        let png_result =
            read_photo_metadata_file(&png, "plain.png").expect("PNG container is recognized");
        assert!(png_result.camera_make.is_none());
        let _ = fs::remove_file(png);

        let heif = write_temp_image("heic", b"\0\0\0\x18ftypheic");
        let error = read_photo_metadata_file(&heif, "photo.heic")
            .err()
            .unwrap_or_default();
        assert!(error.contains("Контейнер HEIC/HEIF не поддерживается"));
        let _ = fs::remove_file(heif);
    }

    #[test]
    fn gps_coordinate_and_altitude_parsers_apply_reference_signs() {
        let coordinate = ExifValue::Rational(vec![(1, 1).into(), (30, 1).into(), (0, 1).into()]);
        let south = ExifValue::Ascii(vec![b"S".to_vec()]);
        let west = ExifValue::Ascii(vec![b"W".to_vec()]);
        assert_eq!(parse_gps_coord(&coordinate, Some(&south)), Some(-1.5));
        assert_eq!(parse_gps_coord(&coordinate, Some(&west)), Some(-1.5));
        let altitude = ExifValue::Rational(vec![(125, 2).into()]);
        assert_eq!(
            parse_gps_altitude(&altitude, Some(&ExifValue::Byte(vec![1]))),
            Some(-62.5)
        );
        assert_eq!(
            parse_gps_altitude(&altitude, Some(&ExifValue::Byte(vec![0]))),
            Some(62.5)
        );
    }
}
