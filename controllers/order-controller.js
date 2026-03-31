const {
    getAllOrders,
    getOrderById,
    updateOrder,
    deleteOrderById,
} = require("../services/orders-service");


// ============ Hien thi danh sach ve ==================
const handleRenderIndex = async (req, res) => {
    const { nameQuery = "", statusQuery = "All" } = req.query;
    const orders = await getAllOrders(nameQuery, statusQuery);
    res.render("index", { orders, nameQuery, statusQuery });
};


//  ================= Hien thi form tao/ sua order

const handleRenderForm = async (req, res) => {
    // lay orderId tu url 
    const orderId = req.params.orderId;

    //neu co orderId, lay du lieu cu , neu khong co order = null
    const order = orderId ? await getOrderById(orderId) : null;

    //render form.ejs  co the dung de tao hoac sua
    res.render("form", { order, isReadonly: false });
};

const handleRenderDetail = async (req, res) => {
    const orderId = req.params.orderId;
    const order = await getOrderById(orderId);

    res.render("form", { order, isReadonly: true });
};

const handleUpdate = async (req, res) => {
    const { orderId } = req.params;

    try {
        await updateOrder(orderId, req.body, req.file);

        //neu thanh cong , redirect ve danh sach
        res.redirect("/");
    } catch (err) {
        // neu co loi , render form lai voi thong bao loi

        res.render("form", {
            order: { orderId, ...req.body },
            error: err.message,
            isReadonly: false,
        });
    }
};

// ==============xoa order==================

const handleDelete = async (req, res) => {
    //lay orderId tu url
    const orderId = req.params.orderId;
    await deleteOrderById(orderId);
    res.redirect("/");
};



module.exports = {
    handleDelete,
    handleRenderDetail,
    handleRenderForm,
    handleRenderIndex,
    handleUpdate,
};