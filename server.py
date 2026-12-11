"""Локальный сервер для статического прогноза погоды.

Запуск:  python server.py
Открывает http://localhost:8000 в браузере и отдаёт index.html, style.css, app.js.
"""

import os
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8000


def main() -> int:
    here = Path(__file__).resolve().parent
    os.chdir(here)

    url = f"http://localhost:{PORT}"
    print(f"Директория: {here}")
    print(f"Открываю {url}")

    server = ThreadingHTTPServer(("127.0.0.1", PORT), SimpleHTTPRequestHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    try:
        webbrowser.open(url)
    except Exception as exc:
        print(f"Не удалось открыть браузер автоматически: {exc}")
        print(f"Открой вручную: {url}")

    print("Остановить сервер: Ctrl+C")
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        print("\nСервер остановлен.")
    return 0


if __name__ == "__main__":
    sys.exit(main())