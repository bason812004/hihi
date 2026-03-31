require('dotenv').config();
const express = require("express")
const multer = require("multer")
const orderController = require("./controllers/order-controller")


//=========== khoi tao express =================
const app = express()

//========morderIdware============
//parse from data
app.use(express.urlencoded({extended :true}))

//cau hinh multer cho upload file 
//memoryStorage: luu file tren RAM thay vi disk 
const upload = multer({storage: multer.memoryStorage()})

//============cau hinh view engine =========
app.set("view engine", "ejs")
app.set("views", "./views")



//===================== router =====================
app.get("/", orderController.handleRenderIndex)
app.get("/form", orderController.handleRenderForm)
app.get("/form/:orderId", orderController.handleRenderForm)
app.get("/orders/:orderId", orderController.handleRenderDetail)


// api routes
//post // tao order moi
app.post(
    "/orders/update",
    upload.single("imageUrl"),
    orderController.handleUpdate
)

//post update order
app.post(
    "/orders/update/:orderId",
    upload.single("imageUrl"),
    orderController.handleUpdate
)

//post delete 
app.post(
    "/orders/delete/:orderId",
    orderController.handleDelete
)


//============= start service============
const PORT = process.env.PORT || 3000
app.listen(PORT, ()=>{
    console.log(`service dang chay tai  https://localhost:${PORT}`)
})