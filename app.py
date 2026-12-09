import os, sqlite3
from flask import Flask, jsonify, request, render_template

app = Flask(__name__)
DB = os.path.join(os.path.dirname(__file__), "diario.db")
T = {  
    "categories": ["name", "color", "monthly_limit"],
    "transactions": ["type", "amount", "description", "date", "category", "payment"],
    "goals": ["name", "target", "deadline"],
    "deposits": ["goal_id", "amount", "date"],
    "subs": ["name", "amount", "day", "category"],
    "diary": ["date", "text"],
}

def db():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

def init():
    c = db()
    for t, cols in T.items():
        c.execute(f"CREATE TABLE IF NOT EXISTS {t}(id INTEGER PRIMARY KEY AUTOINCREMENT,{','.join(cols)})")
    if not c.execute("SELECT 1 FROM categories").fetchone():
        for n, col in [("Alimentação", "#d9962b"), ("Transporte", "#7f93b0"), ("Moradia", "#9fb08c"),
                       ("Lazer", "#c9a7c7"), ("Saúde", "#e29b9b"), ("Salário", "#5f7a4d"), ("Outros", "#b8b8b8")]:
            c.execute("INSERT INTO categories(name,color,monthly_limit) VALUES(?,?,0)", (n, col))
    c.commit(); c.close()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/all")
def all_():
    c = db()
    r = {t: [dict(x) for x in c.execute(f"SELECT * FROM {t} ORDER BY id")] for t in T}
    c.close()
    return jsonify(r)

@app.route("/api/<t>", methods=["POST"])
def add(t):
    if t not in T: return "", 404
    d, cols, c = request.json, T[t], db()
    cur = c.execute(f"INSERT INTO {t}({','.join(cols)}) VALUES({','.join('?' * len(cols))})", [d.get(k) for k in cols])
    c.commit(); i = cur.lastrowid; c.close()
    return jsonify(id=i)

@app.route("/api/<t>/<int:i>", methods=["PUT", "DELETE"])
def mod(t, i):
    if t not in T: return "", 404
    c = db()
    if request.method == "DELETE":
        c.execute(f"DELETE FROM {t} WHERE id=?", (i,))
        if t == "goals": c.execute("DELETE FROM deposits WHERE goal_id=?", (i,))
    else:
        d = {k: v for k, v in request.json.items() if k in T[t]}
        c.execute(f"UPDATE {t} SET {','.join(k + '=?' for k in d)} WHERE id=?", [*d.values(), i])
    c.commit(); c.close()
    return jsonify(ok=True)

if __name__ == "__main__":
    init()
    app.run(debug=True)
