"""Convenience launcher for the interactive Strands tutorial.

Run ``python main.py`` (or press Run in PyCharm) to start the local course
server. You can also run ``uv run python tutorial.py --help`` for options.
"""

from tutorial import main

if __name__ == "__main__":
    raise SystemExit(main())
