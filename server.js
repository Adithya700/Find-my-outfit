require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===============================
// Ensure uploads folder exists
// ===============================
const uploadPath = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath);

// ===============================
// Serve frontend & uploads
// ===============================
app.use(express.static(path.join(__dirname, "../frontend")));
app.use("/uploads", express.static(uploadPath));

// ===============================
// Multer Setup
// ===============================
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadPath),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});

const upload = multer({ storage });

// ===============================
// Upload Item API
// ===============================
app.post("/upload", upload.single("image"), async (req, res) => {
  try {
    const { name, category, color } = req.body;
    let user_id = req.body.user_id;

    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    if (!user_id) return res.status(400).json({ error: "User ID missing" });

    user_id = parseInt(user_id, 10);
    if (isNaN(user_id)) return res.status(400).json({ error: "Invalid User ID" });

    const [userCheck] = await db.execute("SELECT id FROM users WHERE id=?", [user_id]);
    if (userCheck.length === 0) return res.status(404).json({ error: "User not found" });

    const imagePath = `/uploads/${req.file.filename}`;

    await db.execute(
      "INSERT INTO clothing_items (user_id, name, category, color, image_path) VALUES (?, ?, ?, ?, ?)",
      [user_id, name, category, color, imagePath]
    );

    res.status(201).json({ message: "Item uploaded successfully" });
  } catch (error) {
    console.error("UPLOAD ERROR:", error);
    res.status(500).json({ error: "Upload failed" });
  }
});

// ===============================
// Generate Outfit API (THE MISSING PIECE)
// ===============================
app.get("/generate/:userId", async (req, res) => {
  try {
    const userId = req.params.userId;

    // Fetch a random item for each required category
    const top = await getRandomItem(userId, "top");
    const bottom = await getRandomItem(userId, "bottom");
    const shoes = await getRandomItem(userId, "shoes");

    // If any piece is missing, we can't generate a full outfit
    if (!top || !bottom || !shoes) {
      return res.status(404).json({ 
        error: "Not enough items! Please upload at least one Top, one Bottom, and one pair of Shoes." 
      });
    }

    res.json({ top, bottom, shoes });
  } catch (error) {
    console.error("GENERATION ERROR:", error);
    res.status(500).json({ error: "Failed to generate outfit" });
  }
});

// Helper function to pick a random item from the DB
const getRandomItem = async (userId, category) => {
  const [rows] = await db.execute(
    "SELECT * FROM clothing_items WHERE user_id=? AND category=? ORDER BY RAND() LIMIT 1",
    [userId, category]
  );
  
  if (rows[0]) return rows[0];

  // Optional: Fallback to community items if the user has none
  const [fallback] = await db.execute(
    "SELECT * FROM clothing_items WHERE category=? ORDER BY RAND() LIMIT 1",
    [category]
  );
  return fallback[0];
};

// ===============================
// Start Server
// ===============================
app.listen(5000, () => {
  console.log("Server running on http://localhost:5000 🚀");
});