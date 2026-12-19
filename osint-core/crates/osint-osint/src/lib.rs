pub mod traits;
pub mod phone;
pub mod email;
pub mod username;
pub mod ip;
pub mod providers;

use traits::{EnrichmentResult, OsintError, OsintProvider};
use providers::{
    crtsh::CrtShProvider,
    egrul::EgrulProvider,
    nominatim::NominatimProvider,
    rdap::RdapProvider,
    hudsonrock::HudsonRockProvider,
    xposedornot::XposedOrNotProvider,
    gravatar::GravatarProvider,
    github_user::GithubUserProvider,
    wayback::WaybackProvider,
    urlscan::UrlscanProvider,
    phone_offline::PhoneOfflineProvider,
    wikidata::WikidataProvider,
    abstract_api::AbstractApiProvider,
    twilio::TwilioProvider,
    getcontact::GetContactProvider,
    truecaller::TruecallerProvider,
    ipqs::IpqsProvider,
    veriphone::VeriphoneProvider,
    telegram_phone::TelegramPhoneProvider,
    yandex_search::YandexSearchProvider,
};

pub struct OsintEngine {
    providers: Vec<Box<dyn OsintProvider>>,
}

impl OsintEngine {
    pub fn new() -> Self {
        Self {
            providers: vec![
                Box::new(phone::PhoneProvider),
                Box::new(email::EmailProvider),
                Box::new(username::UsernameProvider),
                Box::new(ip::IpProvider),
                Box::new(EgrulProvider),
                Box::new(RdapProvider),
                Box::new(CrtShProvider),
                Box::new(NominatimProvider),
                Box::new(HudsonRockProvider),
                Box::new(XposedOrNotProvider),
                Box::new(GravatarProvider),
                Box::new(GithubUserProvider),
                Box::new(WaybackProvider),
                Box::new(UrlscanProvider),
                Box::new(PhoneOfflineProvider),
                Box::new(WikidataProvider),
                Box::new(AbstractApiProvider),
                Box::new(TwilioProvider),
                Box::new(GetContactProvider),
                Box::new(TruecallerProvider),

                // НОВЫЕ — этап 1
                Box::new(IpqsProvider),
                Box::new(VeriphoneProvider),
                Box::new(TelegramPhoneProvider),

                // НОВЫЙ — этап 2
                Box::new(YandexSearchProvider),
            ],
        }
    }

    pub fn provider_names(&self) -> Vec<&'static str> {
        self.providers.iter().map(|p| p.name()).collect()
    }

    pub async fn enrich(&self, kind: &str, data: &str)
        -> Result<EnrichmentResult, OsintError>
    {
        let mut merged = EnrichmentResult::default();
        let mut found = false;

        for p in &self.providers {
            if !p.supports(kind) { continue; }
            found = true;

            match p.enrich(data).await {
                Ok(res) => {
                    merged.new_entities.extend(res.new_entities);
                    merged.new_relations.extend(res.new_relations);
                    merged.notes.extend(res.notes);
                }
                Err(e) => {
                    merged.notes.push(format!("[{}] {}", p.name(), e));
                }
            }
        }

        if !found {
            return Err(OsintError::Unsupported);
        }

        Ok(merged)
    }
}

impl Default for OsintEngine {
    fn default() -> Self { Self::new() }
}