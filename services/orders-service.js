const { s3Client, dynamoDbClient } = require("../config/aws-config");
const {
  GetCommand,
  PutCommand,
  DeleteCommand,
  ScanCommand,
} = require("@aws-sdk/lib-dynamodb");

const { PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const TableName = "RetailOrders";
const Bucket = process.env.AWS_S3_BUCKET || "retailorderss";

const ALLOWED_CATEGORIES = ["Electronics", "Fashion", "Grocery"];
const ALLOWED_STATUS = ["Pending", "Completed", "Cancelled"];

const parsePositiveNumber = (value, fieldName) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${fieldName} phải lớn hơn 0`);
  }
  return parsed;
};

const validateOrderDate = (rawOrderDate) => {
  if (!rawOrderDate) {
    throw new Error("Vui lòng nhập ngày đặt hàng");
  }

  const selectedDate = new Date(rawOrderDate);
  if (Number.isNaN(selectedDate.getTime())) {
    throw new Error("Ngày đặt hàng không hợp lệ");
  }

  const today = new Date();
  selectedDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  if (selectedDate > today) {
    throw new Error("Ngày đặt hàng không được lớn hơn ngày hiện tại");
  }

  return rawOrderDate;
};

const calculatePricing = ({ category, quantity, unitPrice }) => {
  const totalAmount = quantity * unitPrice;

  let discountRate = 0;
  if (category === "Electronics" && quantity >= 3) {
    discountRate = 0.08;
  }

  if (category === "Fashion" && quantity >= 5) {
    discountRate = 0.12;
  }

  const finalAmount = Number((totalAmount * (1 - discountRate)).toFixed(2));

  return {
    totalAmount,
    finalAmount,
    discountRate,
    discountLabel: discountRate > 0 ? "Được giảm giá" : "Không giảm giá",
  };
};

const sanitizeS3Key = (fileName) => fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

const buildAndValidatePayload = (body, existingOrder = null) => {
  const customerName = (body.customerName || "").trim();
  const productName = (body.productName || "").trim();
  const category = (body.category || "").trim();
  const status = (body.status || "").trim();

  if (!customerName) {
    throw new Error("Tên khách hàng không được để trống");
  }

  if (!productName) {
    throw new Error("Tên sản phẩm không được để trống");
  }

  if (!ALLOWED_CATEGORIES.includes(category)) {
    throw new Error("Category chỉ được là Electronics, Fashion hoặc Grocery");
  }

  if (!ALLOWED_STATUS.includes(status)) {
    throw new Error("Status chỉ được là Pending, Completed hoặc Cancelled");
  }

  const quantity = parsePositiveNumber(body.quantity, "Số lượng");
  const unitPrice = parsePositiveNumber(body.unitPrice, "Đơn giá");
  const orderDate = validateOrderDate(body.orderDate);
  const pricing = calculatePricing({ category, quantity, unitPrice });

  return {
    ...existingOrder,
    customerName,
    productName,
    category,
    quantity,
    unitPrice,
    orderDate,
    status,
    ...pricing,
  };
};

const getAllOrders = async (nameQuery, statusQuery) => {
  const params = { TableName };
  const filterConditions = [];
  const values = {};

  if (nameQuery && nameQuery.trim()) {
    filterConditions.push("(contains(customerName, :nameQuery) OR contains(productName, :nameQuery))");
    values[":nameQuery"] = nameQuery.trim();
  }

  if (statusQuery && statusQuery !== "All") {
    filterConditions.push("#status = :statusQuery");
    values[":statusQuery"] = statusQuery;
    params.ExpressionAttributeNames = { "#status": "status" };
  }

  if (filterConditions.length > 0) {
    params.FilterExpression = filterConditions.join(" AND ");
    params.ExpressionAttributeValues = values;
  }

  const data = await dynamoDbClient.send(new ScanCommand(params));
  const orders = data.Items || [];

  return orders.sort((a, b) => {
    const dateA = new Date(a.createdAt || a.orderDate || 0).getTime();
    const dateB = new Date(b.createdAt || b.orderDate || 0).getTime();
    return dateB - dateA;
  });
};

const getOrderById = async (orderId) => {
  const data = await dynamoDbClient.send(
    new GetCommand({
      TableName,
      Key: { orderId },
    })
  );

  return data.Item || null;
};

const uploadImageIfNeeded = async (file, currentImageUrl) => {
  if (!file) {
    return currentImageUrl;
  }

  const key = `${Date.now()}-${sanitizeS3Key(file.originalname)}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  if (currentImageUrl) {
    const oldKey = currentImageUrl.split("/").pop();
    if (oldKey) {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket,
          Key: oldKey,
        })
      );
    }
  }

  return `https://${Bucket}.s3.amazonaws.com/${key}`;
};

const updateOrder = async (orderId, body, file) => {
  const isUpdate = Boolean(orderId);
  const generatedOrderId = Date.now().toString();

  let existingOrder = null;
  if (isUpdate) {
    existingOrder = await getOrderById(orderId);
    if (!existingOrder) {
      throw new Error("Không tìm thấy order");
    }
  }

  const validatedPayload = buildAndValidatePayload(body, existingOrder);
  const imageUrl = await uploadImageIfNeeded(file, existingOrder?.imageUrl || body.imageUrl || "");

  const orderData = {
    orderId: orderId || generatedOrderId,
    createdAt: existingOrder?.createdAt || new Date().toISOString(),
    imageUrl,
    ...validatedPayload,
  };

  await dynamoDbClient.send(
    new PutCommand({
      TableName,
      Item: orderData,
    })
  );
};

const deleteOrderById = async (orderId) => {
  const data = await dynamoDbClient.send(
    new GetCommand({
      TableName,
      Key: { orderId },
    })
  );

  if (data.Item?.imageUrl) {
    const key = data.Item.imageUrl.split("/").pop();
    if (key) {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket,
          Key: key,
        })
      );
    }
  }

  await dynamoDbClient.send(
    new DeleteCommand({
      TableName,
      Key: { orderId },
    })
  );
};

module.exports = {
  getAllOrders,
  getOrderById,
  updateOrder,
  deleteOrderById,
};
