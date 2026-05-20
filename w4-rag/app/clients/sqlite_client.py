import sqlite3

DB_PATH = "app/data/geekbrain.db"


def get_connection():
    return sqlite3.connect(DB_PATH)