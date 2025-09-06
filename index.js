import 'dotenv/config';
import express from "express";
import mysql from "mysql2";
import cors from "cors";
import axios from "axios";
import multer from "multer";
import path from "path";

const app = express();
app.use(cors());
app.use(express.json());

// ----------------- Multer for file uploads -----------------
const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });
app.use("/uploads", express.static("uploads"));

// ----------------- MySQL Connection -----------------
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: "utf8mb4",
});
 


db.connect((err) => {
  if (err) console.error("❌ MySQL connection failed:", err);
  else console.log("✅ MySQL connected successfully!");

});

app.post("/api/profile", upload.single("logo"), (req, res) => {
  const { name, phone, email, address } = req.body;
  const logo = req.file ? `/uploads/${req.file.filename}` : null;

  // ✅ First check if a profile already exists
  db.query("SELECT id FROM profile ORDER BY id DESC LIMIT 1", (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    if (results.length > 0) {
      // ✅ Update existing profile
      const id = results[0].id;
      const sql = `
        UPDATE profile
        SET name=?, phone=?, email=?, address=?, logo=IFNULL(?, logo)
        WHERE id=?`;

      db.query(sql, [name, phone, email, address, logo, id], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.json({
          id,
          logo: logo ? `http://localhost:5000${logo}` : null,
          name,
          phone,
          email,
          address,
        });
      });
    } else {
      // ✅ Insert new profile if none exists
      const sql = `INSERT INTO profile (logo, name, phone, email, address) VALUES (?, ?, ?, ?, ?)`;
      db.query(sql, [logo, name, phone, email, address], (err3, result) => {
        if (err3) return res.status(500).json({ error: err3.message });
        res.json({
          id: result.insertId,
          logo: logo ? `http://localhost:5000${logo}` : null,
          name,
          phone,
          email,
          address,
        });
      });
    }
  });
});


app.get("/api/profile", (req, res) => {
  db.query("SELECT * FROM profile ORDER BY id DESC LIMIT 1", (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!results.length)
      return res.status(404).json({ error: "No profile found" });

    const profile = results[0];
    res.json({
      ...profile,
      logo: profile.logo ? `http://localhost:5000${profile.logo}` : null,
    });
  });
});

// ----------------- Payments -----------------

// Get latest profile
app.get("/api/profile/latest", (req, res) => {
  db.query(
    "SELECT * FROM profile ORDER BY id DESC LIMIT 1",
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });

      if (results.length === 0) {
        return res.json({});
      }

      const profile = results[0];

      // ✅ prepend http://localhost:5000 for frontend
      if (profile.logo) {
        profile.logo = `http://localhost:5000${profile.logo}`;
      }

      res.json(profile);
    }
  );
});


app.post("/api/payments", (req, res) => {
  const {
    name_en,
    name_ta,
    city_en,
    city_ta,
    thai_maman_en,
    thai_maman_ta,
    amount,
  } = req.body;

  const sql = `
    INSERT INTO payments 
    (name_en, name_ta, city_en, city_ta, thai_maman_en, thai_maman_ta, amount) 
    VALUES (?, ?, ?, ?, ?, ?, ?)`;

  db.query(
    sql,
    [name_en, name_ta, city_en, city_ta, thai_maman_en, thai_maman_ta, amount],
    (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: result.insertId, ...req.body });
    }
  );
});

app.get("/api/payments", (req, res) => {
  db.query("SELECT * FROM payments ORDER BY id DESC", (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

app.delete("/api/payments/:id", (req, res) => {
  db.query("DELETE FROM payments WHERE id = ?", [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: "Database error" });
    res.json({ success: true });
  });
});

app.delete("/api/payments", (req, res) => {
  db.query("DELETE FROM payments", (err) => {
    if (err) return res.status(500).json({ error: "Database error" });
    res.json({ success: true });
  });
});

// ----------------- Clients Routes -----------------
app.get("/api/clients", (req, res) => {
  db.query(
    "SELECT id, name, venue, address, date, `function` FROM clients",
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(results);
    }
  );
});

app.post("/api/clients", (req, res) => {
  const { name, venue, address, date, function: func } = req.body;
  const sql =
    "INSERT INTO clients (name, venue, address, date, `function`) VALUES (?, ?, ?, ?, ?)";
  db.query(sql, [name, venue, address, date, func], (err, result) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({
      id: result.insertId,
      name,
      venue,
      address,
      date,
      function: func,
    });
  });
});

app.get("/api/clients/:id", (req, res) => {
  const { id } = req.params;
  db.query(
    "SELECT id, name, venue, address, date, `function` FROM clients WHERE id = ?",
    [id],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!results.length)
        return res.status(404).json({ error: "Client not found" });
      res.json(results[0]);
    }
  );
});

// ✅ Delete one client
app.delete("/api/clients/:id", (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM clients WHERE id = ?", [id], (err, result) => {
    if (err) {
      console.error("❌ Delete failed:", err);
      return res.status(500).json({ error: "Delete failed" });
    }
    res.json({ success: true });
  });
});

// ✅ Delete all clients
app.delete("/api/clients", (req, res) => {
  db.query("DELETE FROM clients", (err, result) => {
    if (err) {
      console.error("❌ Delete all failed:", err);
      return res.status(500).json({ error: "Delete all failed" });
    }
    res.json({ success: true });
  });
});


// ----------------- Transliteration -----------------
app.post("/api/transliterate", async (req, res) => {
  try {
    const { text, lang } = req.body;
    if (!text || !lang)
      return res.status(400).json({ error: "Text and lang are required" });

    const apiLang = lang === "ta" ? "tam" : "eng";
    const response = await axios.post(
      `https://xlit-api.ai4bharat.org/v0/${apiLang}/transliterate`,
      { text: [text] },
      { headers: { "Content-Type": "application/json" } }
    );
    res.json({ transliterated_text: response.data?.result?.[0]?.target || text });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Transliteration failed" });
  }
});

// ----------------- Print Log -----------------
app.post("/api/print-log", (req, res) => {
  const { receipt, data, owner } = req.body;
  console.log("\n================= 🧾 RECEIPT LOG =================");
  if (owner) console.log(`Owner: ${owner.owner_name} (${owner.owner_location})`);
  if (data) console.log(`Name: ${data.name_en} / ${data.name_ta}`);
  if (data) console.log(`City: ${data.city_en} / ${data.city_ta}`);
  if (data) console.log(`Amount: ₹${data.amount}`);
  console.log("=================================================\n");
  res.json({ success: true, message: "Receipt logged in terminal" });
});

// ----------------- Start Server -----------------
app.listen(5000, () =>
  console.log("🚀 Server running on http://localhost:5000")
);
