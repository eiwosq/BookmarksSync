from __future__ import annotations

from datetime import datetime, timezone


def sample_snapshot():
    return {
        "protocolVersion": 2,
        "source": "chrome",
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "bookmarks": [
            {
                "type": "folder",
                "title": "Development",
                "children": [
                    {"type": "bookmark", "title": "Example", "url": "https://example.com/"},
                    {
                        "type": "folder",
                        "title": "References",
                        "children": [
                            {"type": "bookmark", "title": "OpenAI", "url": "https://openai.com/"},
                        ],
                    },
                ],
            },
            {"type": "bookmark", "title": "Mail", "url": "mailto:user@example.com"},
        ],
    }
