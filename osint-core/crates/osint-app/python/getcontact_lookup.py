"""
GetContact lookup sidecar.
Использование: python getcontact_lookup.py <phone_number>
Возвращает JSON на stdout:
{
    "ok": true,
    "name": "Иван Иванов",
    "tags": ["Иван", "Сантехник", "Мастер"],
    "tag_count": 3,
    "email": "ivan@example.com"
}
или
{
    "ok": false,
    "error": "текст ошибки"
}
"""
import sys
import json
import os
import traceback

# Путь к getcontact-cli. Установи его:
# git clone https://github.com/xdreizein666/getcontact-cli
# cd getcontact-cli
# pip install -r requirements.txt
GETCONTACT_PATH = os.environ.get("GETCONTACT_PATH", r"C:\osint\tools\getcontact-cli")


def lookup(phone: str) -> dict:
    """Запускает GetContact CLI и парсит результат."""
    sys.path.insert(0, GETCONTACT_PATH)

    try:
        # Импорт модуля getcontact-cli
        # Точное имя модуля зависит от версии: gtc, getcontact, main
        import importlib
        gtc = None
        for modname in ("gtc", "getcontact", "main"):
            try:
                gtc = importlib.import_module(modname)
                break
            except ImportError:
                continue

        if gtc is None:
            return {
                "ok": False,
                "error": f"Не удалось найти модуль getcontact-cli в {GETCONTACT_PATH}. "
                         f"Проверь, что репозиторий склонирован и зависимости установлены."
            }

        # Пытаемся вызвать функцию поиска.
        # В getcontact-cli обычно есть функция search() или get_profile().
        result = None
        for fn_name in ("search", "get_profile", "lookup", "get_contact"):
            fn = getattr(gtc, fn_name, None)
            if callable(fn):
                result = fn(phone)
                break

        if result is None:
            return {
                "ok": False,
                "error": "Не найдена функция поиска в модуле getcontact-cli."
            }

        # Нормализуем результат
        name = ""
        tags = []
        email = ""

        if isinstance(result, dict):
            name = result.get("name") or result.get("display_name") or ""
            tags = result.get("tags") or result.get("tag_list") or []
            email = result.get("email") or ""
        elif isinstance(result, (list, tuple)):
            tags = [str(x) for x in result]

        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]

        return {
            "ok": True,
            "name": name.strip(),
            "tags": tags,
            "tag_count": len(tags),
            "email": email.strip(),
        }

    except Exception as e:
        return {
            "ok": False,
            "error": f"{type(e).__name__}: {e}\n{traceback.format_exc()}"
        }


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "error": "Укажи номер телефона аргументом."}))
        return

    phone = sys.argv[1].strip()
    result = lookup(phone)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()