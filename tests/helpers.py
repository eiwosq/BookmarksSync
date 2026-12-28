from __future__ import annotations

from datetime import datetime, timezone


def sample_snapshot():
    return {
        "protocolVersion": 1,
        "source": "chrome",
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "windows": [
            {
                "sourceWindowId": 10,
                "index": 0,
                "focused": True,
                "tabs": [
                    {
                        "id": "101",
                        "url": "https://example.com/",
                        "title": "Example",
                        "index": 0,
                        "windowId": 10,
                        "windowIndex": 0,
                        "pinned": False,
                        "active": True,
                        "lastAccessed": 1720000000000,
                    },
                    {
                        "id": "102",
                        "url": "https://openai.com/",
                        "title": "OpenAI",
                        "index": 1,
                        "windowId": 10,
                        "windowIndex": 0,
                        "pinned": True,
                        "active": False,
                    },
                ],
            }
        ],
    }
