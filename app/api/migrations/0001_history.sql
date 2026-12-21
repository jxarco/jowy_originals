-- Historial de pedidos (README §20). Todo ANÓNIMO: ni nombres, ni direcciones, ni teléfonos, ni emails de clientes.
-- Plan gratuito de D1: cada índice cuesta una escritura más por fila, así que solo los que usan las consultas.

-- Cada vez que la app guarda algo (cargar pedidos, sacar etiquetas, seguimiento) es un lote: quién, cuándo y de qué fichero.
CREATE TABLE imports (
  id          INTEGER PRIMARY KEY,
  company_id  TEXT    NOT NULL,
  channel     TEXT    NOT NULL,             -- shein, leroy-merlin, web-jowy…
  kind        TEXT    NOT NULL,             -- orders, labels, tracking
  file_hash   TEXT,                         -- SHA-256 del fichero: el mismo fichero no se guarda dos veces
  file_name   TEXT,
  created_by  TEXT    NOT NULL,             -- email de Access (empleado, no cliente)
  created_at  TEXT    NOT NULL,
  lines_total INTEGER NOT NULL DEFAULT 0,
  lines_new   INTEGER NOT NULL DEFAULT 0,
  undone_at   TEXT                          -- deshecho (las líneas que creó se borran)
);
CREATE INDEX imports_by_file ON imports (company_id, file_hash) WHERE file_hash IS NOT NULL;
CREATE INDEX imports_by_date ON imports (company_id, created_at);

-- Una fila por línea de pedido. La clave única hace que volver a cargar un pedido lo ACTUALICE, nunca lo duplique.
CREATE TABLE order_lines (
  id              INTEGER PRIMARY KEY,
  company_id      TEXT    NOT NULL,
  channel         TEXT    NOT NULL,
  order_id        TEXT    NOT NULL,
  line_key        TEXT    NOT NULL,
  order_date      TEXT    NOT NULL,         -- AAAA-MM-DD
  country         TEXT    NOT NULL,         -- ES, PT, FR, IT
  province        TEXT,                     -- 2 primeros dígitos del CP
  platform_sku    TEXT    NOT NULL,
  sku             TEXT,                     -- SKU interno (packs: varios separados por comas)
  quantity        INTEGER NOT NULL,
  amount_net      REAL,                     -- sin IVA, como el albarán
  amount_gross    REAL,                     -- tal como viene (con IVA)
  status          TEXT    NOT NULL DEFAULT 'received', -- received → shipped; cancelled y returned son finales
  shipped_at      TEXT,
  carrier         TEXT,
  tracking        TEXT,
  first_import_id INTEGER NOT NULL REFERENCES imports (id),
  last_import_id  INTEGER NOT NULL REFERENCES imports (id),
  created_at      TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL,
  UNIQUE (company_id, channel, order_id, line_key)
);
CREATE INDEX lines_by_date     ON order_lines (company_id, order_date);
CREATE INDEX lines_by_order    ON order_lines (company_id, order_id);
CREATE INDEX lines_by_tracking ON order_lines (company_id, tracking) WHERE tracking IS NOT NULL;
CREATE INDEX lines_by_import   ON order_lines (first_import_id);
