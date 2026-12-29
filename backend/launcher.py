
import socket
import threading
import time
import webbrowser

import uvicorn
import main


HOST = "127.0.0.1"
PORT = 8000
URL = f"http://{HOST}:{PORT}"


def wait_for_server():
    for _ in range(60):
        try:
            with socket.create_connection((HOST, PORT), timeout=1):
                webbrowser.open(URL)
                return
        except OSError:
            time.sleep(1)

    print("Не удалось запустить FixTrack. Проверь настройки.")


if __name__ == "__main__":
    threading.Thread(
        target=wait_for_server,
        daemon=True
    ).start()

    uvicorn.run(
        main.app,
        host=HOST,
        port=PORT,
        reload=False
    )
