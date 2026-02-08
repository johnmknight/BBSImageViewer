@echo off
echo Starting BBSImageViewer...
cd /d "%~dp0server"
if not exist venv (
    echo Creating virtual environment...
    python -m venv venv
    call venv\Scripts\activate
    pip install -r requirements.txt
) else (
    call venv\Scripts\activate
)
echo Server starting at http://127.0.0.1:8200
python main.py
