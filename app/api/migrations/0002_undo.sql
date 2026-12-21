-- Deshacer lotes (README §20). Cuando un lote modifica una línea que ya existía, se guarda cómo estaba antes, para
-- poder devolverla a ese estado. Las líneas que crea el lote no necesitan nada: deshacer las borra.

CREATE TABLE import_changes (
  import_id INTEGER NOT NULL REFERENCES imports (id),
  line_id   INTEGER NOT NULL,               -- order_lines.id
  before    TEXT    NOT NULL,               -- JSON con los campos de la línea antes del lote
  PRIMARY KEY (import_id, line_id)
) WITHOUT ROWID;

-- Quién deshizo el lote (email de Access, como created_by)
ALTER TABLE imports ADD COLUMN undone_by TEXT;
