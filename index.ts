import express from "express"
import cors from "cors"
// import { PrismaClient } from "@prisma/client"
import PrismaPkg from "@prisma/client"
const { PrismaClient } = PrismaPkg

const prisma = new PrismaClient()
const app = express()
const PORT = 3001

app.use(cors())
app.use(express.json())

// --- ROUTES: EXPENSES (Transactions) ---

// 1. GET ALL: Hydrates the Dashboard
app.get("/api/expenses", async (req, res) => {
  try {
    const expenses = await prisma.expense.findMany({
      orderBy: { date: "desc" },
      include: { category: true }, // Joins category data
    })
    res.json(expenses)
  } catch (error) {
    res.status(500).json({ error: "EDITH: Failed to fetch expenses" })
  }
})

// 2. CREATE (POST)
app.post("/api/expenses", async (req, res) => {
  try {
    const { amount, description, type, categoryId, beneficiary } = req.body
    const result = await prisma.expense.create({
      data: {
        amount, // Prisma handles Decimal conversion automatically
        description,
        type,
        beneficiary,
        category: { connect: { id: categoryId } },
        date: new Date(),
      },
    })
    res.json(result)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: "EDITH: Creation failed" })
  }
})

// 3. DELETE
app.delete("/api/expenses/:id", async (req, res) => {
  try {
    const { id } = req.params
    await prisma.expense.delete({
      where: { id: Number(id) }, // PARSE INT: Expenses have Numeric IDs
    })
    res.json({ message: "Expense deleted successfully" })
  } catch (error) {
    res.status(500).json({ error: "EDITH: Deletion failed" })
  }
})

// 4. UPDATE (PATCH) - Granular Updates
app.patch("/api/expenses/:id", async (req, res) => {
  try {
    const { id } = req.params
    const { amount, description, type, categoryId, beneficiary } = req.body

    const result = await prisma.expense.update({
      where: { id: Number(id) },
      data: {
        amount,
        description,
        type,
        beneficiary,
        // Only connect category if categoryId is provided
        ...(categoryId && { category: { connect: { id: categoryId } } }),
      },
    })
    res.json(result)
  } catch (error) {
    res.status(500).json({ error: "EDITH: Patch update failed" })
  }
})

// --- ROUTES: CATEGORIES ---

// 1. GET ALL
app.get("/api/categories", async (req, res) => {
  try {
    const categories = await prisma.expenseCategory.findMany()
    res.json(categories)
  } catch (error) {
    res.status(500).json({ error: "EDITH: Failed to fetch categories" })
  }
})

// 2. CREATE
app.post("/api/categories", async (req, res) => {
  try {
    const { id, name, type } = req.body
    const result = await prisma.expenseCategory.create({
      data: {
        id, // String ID (e.g., "fuel-sales")
        name,
        type,
      },
    })
    res.json(result)
  } catch (error) {
    res.status(500).json({ error: "EDITH: Category creation failed" })
  }
})

// 3. DELETE
app.delete("/api/categories/:id", async (req, res) => {
  try {
    const { id } = req.params
    await prisma.expenseCategory.delete({
      where: { id: id }, // NO PARSE: Categories have String IDs
    })
    res.json({ message: "Category deleted" })
  } catch (error) {
    res.status(500).json({ error: "EDITH: Category deletion failed" })
  }
})

// --- SERVER START ---
const server = app.listen(PORT, () =>
  console.log(`EDITH: API Server online at http://localhost:${PORT}`)
)

process.on("SIGTERM", () => {
  server.close(() => prisma.$disconnect())
})
