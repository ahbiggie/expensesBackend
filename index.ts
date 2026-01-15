import express from "express"
import cors from "cors"
import { PrismaClient } from "@prisma/client"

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

    // DEBUG: Print what the frontend sent us
    console.log("Received Payload:", req.body)

    const result = await prisma.expense.create({
      data: {
        amount,
        description,
        type, // Ensure this matches "EXPENSE" or "INCOME" exactly (Case Sensitive!)
        beneficiary,
        date: new Date(),
        // SAFETY CHECK: Only try to connect if we actually have a Category ID
        ...(categoryId && {
          category: {
            connect: { id: categoryId },
          },
        }),
      },
    })

    console.log("SUCCESS: Expense Created", result)
    res.json(result)
  } catch (error) {
    console.error("FAILURE LOG:", error) // <--- This will tell us the exact reason in the terminal
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error"
    res.status(500).json({ error: "Creation failed", details: errorMessage })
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
    // DEBUG: Print payload
    console.log("Creating Category:", req.body)

    const result = await prisma.expenseCategory.create({
      data: {
        id,
        name,
        type,
      },
    })
    res.json(result)
  } catch (error) {
    console.error("Category Creation Failed:", error)
    // Check for Prisma unique constraint error (P2002)
    if ((error as any).code === 'P2002') {
         return res.status(409).json({ error: "Category already exists" })
    }
    res.status(500).json({ error: "Category creation failed" })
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

// 4. UPDATE (PATCH)
app.patch("/api/categories/:id", async (req, res) => {
  try {
    const { id } = req.params
    const { name, type } = req.body

    // Check if ID is changing (renaming category)
    const newId = req.body.id

    if (newId && newId !== id) {
        // Prisma doesn't support changing ID directly easily if there are relations
        // without cascade update, but let's try or just update name/type
        // ideally we create new and migrate, but for now let's assume simple update
        // If ID is foreign key, this might fail.
        // For safety in this iteration, we focus on name/type unless user explicitly handles ID migration logic
    }

    const result = await prisma.expenseCategory.update({
      where: { id: id },
      data: {
        name,
        type,
        // Allow ID update if Prisma schema allows cascade or if no relations break
         ...(newId && newId !== id && { id: newId })
      },
    })
    res.json(result)
  } catch (error) {
    res.status(500).json({ error: "EDITH: Category update failed" })
  }
})

// --- ROUTES: REIMBURSEMENT REQUESTS ---

// 1. GET ALL
app.get("/api/reimbursements", async (req, res) => {
  try {
    const requests = await prisma.reimbursementRequest.findMany({
      orderBy: { requestDate: "desc" },
      include: { expenses: true },
    })
    res.json(requests)
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch reimbursement requests" })
  }
})

// 2. CREATE (POST)
app.post("/api/reimbursements", async (req, res) => {
  try {
    // transactionIds is an array of IDs from the frontend
    const { startDate, endDate, totalAmount, transactionIds, notes } = req.body

    const result = await prisma.reimbursementRequest.create({
      data: {
        startDate: new Date(startDate), // Ensure Date type
        endDate: new Date(endDate),
        totalAmount,
        notes,
        status: "PENDING",
        // Connect existing expenses to this request
        expenses: {
          connect: transactionIds.map((id: number) => ({ id })),
        },
      },
      include: { expenses: true },
    })
    res.json(result)
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: "Reimbursement creation failed" })
  }
})

// 3. DELETE
app.delete("/api/reimbursements/:id", async (req, res) => {
  try {
    const { id } = req.params
    // Prisma handles disconnecting relations if configured, or just deletes the request row.
    // Expenses will just have reimbursementId set to null if using SetNull on delete,
    // or we might need explicit disconnect if strict.
    // Assuming standard behavior:
    await prisma.reimbursementRequest.delete({
      where: { id },
    })
    res.json({ message: "Reimbursement request deleted" })
  } catch (error) {
    res.status(500).json({ error: "Deletion failed" })
  }
})

// 4. UPDATE STATUS (PATCH)
app.patch("/api/reimbursements/:id/status", async (req, res) => {
  try {
    const { id } = req.params
    const { status, approvalDate, approvedBy } = req.body

    const result = await prisma.reimbursementRequest.update({
      where: { id },
      data: {
        status, // "PENDING", "APPROVED", "REJECTED"
        ...(approvalDate && { approvalDate }), // Optional
        // approvedBy is not in the schema provided in snippet but good to have if added later
        // Ignore approvedBy for now based on snippet, or pass it if schema has it (schema snippet didn't show it explicitly but interface did)
      },
    })
    res.json(result)
  } catch (error) {
    res.status(500).json({ error: "Status update failed" })
  }
})

// --- SERVER START ---
const server = app.listen(PORT, () =>
  console.log(`EDITH: API Server online at http://localhost:${PORT}`)
)

process.on("SIGTERM", () => {
  server.close(() => prisma.$disconnect())
})
