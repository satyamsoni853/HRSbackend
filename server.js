const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 10000;

// Middleware
app.use(cors());
app.use(express.json());

// Database Connection
const connectionString =
  "postgresql://neondb_owner:npg_DhC2nsVrfA1t@ep-raspy-voice-ahirysd4-pooler.c-3.us-east-1.aws.neon.tech/neondb?sslmode=require";

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
});

// Initialize Tables
const initDB = async () => {
  try {
    await pool.query(`
            CREATE TABLE IF NOT EXISTS employees (
                id SERIAL PRIMARY KEY,
                full_name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                position VARCHAR(255),
                department VARCHAR(255),
                is_active BOOLEAN DEFAULT TRUE
            );
        `);
    await pool.query(`
            CREATE TABLE IF NOT EXISTS attendance (
                id SERIAL PRIMARY KEY,
                employee_id INTEGER REFERENCES employees(id) ON DELETE CASCADE,
                date DATE NOT NULL,
                status VARCHAR(50) NOT NULL
            );
        `);
    console.log("Database tables checked/created.");
  } catch (err) {
    console.error("Error initializing DB:", err);
  }
};

initDB();

// --- ROUTES ---

// 1. Get All Employees
app.get("/employees/", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM employees ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Single Employee
app.get("/employees/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("SELECT * FROM employees WHERE id = $1", [
      id,
    ]);
    if (result.rows.length === 0) {
      return res.status(404).json({ detail: "Employee not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Create Employee
app.post("/employees/", async (req, res) => {
  try {
    const { full_name, email, position, department, is_active } = req.body;
    const result = await pool.query(
      "INSERT INTO employees (full_name, email, position, department, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [full_name, email, position, department, is_active],
    );
    res.json(result.rows[0]);
  } catch (err) {
    // Handle unique constraint violation
    if (err.code === "23505") {
      return res
        .status(400)
        .json({ detail: "An employee with this email already exists." });
    }
    res.status(500).json({ error: err.message });
  }
});

// 4. Delete Employee
app.delete("/employees/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM employees WHERE id = $1", [id]);
    res.json({ message: "Employee deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Get Attendance (with filters)
app.get("/attendance/", async (req, res) => {
  try {
    const { date, employee_id } = req.query;
    let query = "SELECT * FROM attendance";
    let params = [];
    let conditions = [];

    if (date) {
      params.push(date);
      conditions.push(`date = $${params.length}`);
    }
    if (employee_id) {
      params.push(employee_id);
      conditions.push(`employee_id = $${params.length}`);
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    const result = await pool.query(query, params);
    // Format date string to YYYY-MM-DD
    const formatted = result.rows.map((row) => ({
      ...row,
      date: new Date(row.date).toISOString().split("T")[0],
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Mark Attendance
app.post("/attendance/", async (req, res) => {
  try {
    const { employee_id, date, status } = req.body;

    // Upsert logic: Check if exists, update if so, else insert
    const check = await pool.query(
      "SELECT * FROM attendance WHERE employee_id = $1 AND date = $2",
      [employee_id, date],
    );

    if (check.rows.length > 0) {
      const update = await pool.query(
        "UPDATE attendance SET status = $3 WHERE id = $1 RETURNING *",
        [check.rows[0].id, date, status],
      );
      return res.json(update.rows[0]);
    } else {
      const insert = await pool.query(
        "INSERT INTO attendance (employee_id, date, status) VALUES ($1, $2, $3) RETURNING *",
        [employee_id, date, status],
      );
      return res.json(insert.rows[0]);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(
    `Node.js Backend (Real Database) listening at http://localhost:${port}`,
  );
});
