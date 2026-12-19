"""
Truecaller lookup sidecar.
Использование: python truecaller_lookup.py <phone_number> <country_code> <installation_id>
Возвращает JSON на stdout.
"""
import sys
import json
import traceback
import asyncio


def lookup(phone: str, country: str, installation_id: str) -> dict:
    try:
        from truecallerpy import search_phonenumber
    except ImportError:
        return {
            "ok": False,
            "error": "Модуль truecallerpy не установлен. Выполни: pip install truecallerpy"
        }

    try:
        response = asyncio.run(
            search_phonenumber(phone, country, installation_id)
        )
    except Exception as e:
        return {
            "ok": False,
            "error": f"{type(e).__name__}: {e}\n{traceback.format_exc()}"
        }

    if not response:
        return {"ok": False, "error": "Truecaller вернул пустой ответ."}

    # Извлекаем данные из структуры ответа
    data = response.get("data", []) if isinstance(response, dict) else []
    if not data:
        return {"ok": False, "error": "Truecaller: данные не найдены."}

    record = data[0] if isinstance(data, list) else data

    name = record.get("name") or ""
    phones = record.get("phoneNumbers") or []
    emails = record.get("internetAddresses") or []
    addresses = record.get("addresses") or []
    tags = record.get("tags") or []

    # Теги из Truecaller — список {tag: "..."}
    tag_list = []
    for t in tags:
        if isinstance(t, dict):
            val = t.get("tag") or t.get("name") or ""
            if val:
                tag_list.append(val)
        elif isinstance(t, str):
            tag_list.append(t)

    return {
        "ok": True,
        "name": name,
        "tags": tag_list,
        "tag_count": len(tag_list),
        "phones": [p.get("e164Format") for p in phones if isinstance(p, dict)],
        "emails": [e.get("id") for e in emails if isinstance(e, dict)],
        "addresses": [a.get("address") for a in addresses if isinstance(a, dict)],
    }


def main():
    if len(sys.argv) < 4:
        print(json.dumps({
            "ok": False,
            "error": "Использование: truecaller_lookup.py <phone> <country_code> <installation_id>"
        }, ensure_ascii=False))
        return

    phone = sys.argv[1].strip()
    country = sys.argv[2].strip().upper()
    installation_id = sys.argv[3].strip()

    result = lookup(phone, country, installation_id)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()