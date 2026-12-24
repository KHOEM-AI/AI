import json, time, urllib.request
from pathlib import Path

env_file = Path(__file__).with_name(".env.telegram")
cfg = dict(line.split("=", 1) for line in env_file.read_text().splitlines() if "=" in line)
API = f"https://api.telegram.org/bot{cfg['BOT_TOKEN']}/"
AI_URL = cfg.get("AI_URL", "")

def post(url, data, timeout=60):
    req = urllib.request.Request(url, json.dumps(data).encode(),
                                 {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.load(res)

def ask_ai(text, chat_id):
    lines = (Path.home() / "KI/.env").read_text().splitlines()
    key = next(l.split("=", 1)[1] for l in lines if l.startswith("KHOEM_API_KEY="))
    data = {"messages": [{"role": "user", "content": text}], "sessionId": f"tg-{chat_id}"}
    req = urllib.request.Request("http://127.0.0.1:8787/api/chat", json.dumps(data).encode(),
                                 {"Content-Type": "application/json", "x-api-key": key})
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.load(res)["reply"]

HELP = (
    "សួស្ដី! ខ្ញុំជាបូត KHOEM-AI។\n"
    "សួរខ្ញុំជាភាសាខ្មែរបានអំពីភ្នំពេញ៖ កន្លែងដើរលេង ផ្សារ ម្ហូប កាហ្វេ សណ្ឋាគារ ផ្ទះជួល "
    "មន្ទីរពេទ្យ សាលារៀន ការធ្វើដំណើរ ធនាគារ ស៊ីមកាត Wi-Fi និងសេវាជួសជុល។\n"
    "សរសេរខ្លីៗក៏បាន ឧទាហរណ៍៖ «មាត់ទន្លេ» ឬ «សួនច្បារ»។"
)

def command_reply(text):
    """Answer /start and /help here (also /start@BotName); anything else goes to the AI."""
    words = text.strip().split()
    cmd = words[0].split("@")[0].lower() if words else ""
    return HELP if cmd in ("/start", "/help") else None

def is_owner(chat_id):
    f = env_file.with_name(".env.owner")
    if not f.exists():
        f.write_text(str(chat_id))
    return f.read_text() == str(chat_id)

def main():
    offset = 0
    print("Bot running... (Ctrl+C to stop)")
    while True:
        try:
            updates = post(API + "getUpdates", {"offset": offset, "timeout": 30})
            for u in updates["result"]:
                offset = u["update_id"] + 1
                msg = u.get("message", {})
                if "text" not in msg or not is_owner(msg["chat"]["id"]):
                    continue
                reply = command_reply(msg["text"])
                if reply is None:
                    try:
                        reply = ask_ai(msg["text"], msg["chat"]["id"])
                    except Exception as e:
                        print("AI error:", e)
                        reply = "AI មិនទាន់ឆ្លើយបានទេ។"
                post(API + "sendMessage",
                     {"chat_id": msg["chat"]["id"], "text": str(reply)[:4000]})
        except Exception as e:
            print("Error:", e)
            time.sleep(5)

if __name__ == "__main__":
    main()
