"""Export the old Flask SQLite enquiry database to a private CSV file."""
import csv
import sqlite3
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
DB = BASE / "instance" / "enquiries.sqlite3"
OUT = BASE / "enquiries-backup.csv"

if not DB.exists():
    raise SystemExit(f"SQLite database not found: {DB}")

with sqlite3.connect(DB) as conn, OUT.open("w", newline="", encoding="utf-8-sig") as f:
    conn.row_factory = sqlite3.Row
    rows = conn.execute("""
        SELECT created_at, name, organisation, email, phone, enquiry_type, message
        FROM enquiries ORDER BY id ASC
    """).fetchall()
    writer = csv.writer(f)
    writer.writerow(["created_at", "name", "organisation", "email", "phone", "enquiry_type", "message"])
    for row in rows:
        writer.writerow([row[k] for k in row.keys()])

print(f"Exported {len(rows)} enquiries to {OUT}")
print("This CSV contains personal data. Keep it private and do not commit it to GitHub.")
