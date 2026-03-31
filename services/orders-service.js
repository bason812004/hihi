const {s3Client, dynamoDbClient} = require('../config/aws-config')
const {
    GetCommand, 
    PutCommand,
    DeleteCommand,
    ScanCommand
} = require('@aws-sdk/lib-dynamodb')

const {
    PutObjectCommand,
    DeleteObjectCommand
} = require('@aws-sdk/client-s3')
 

const TableName = "RetailOrders"
const Bucket = "retailorderss"



// ============ HÀM 1: Lay tat ca orders va FILTER ============
const getAllOrders = async(nameQuery, statusQuery ) =>{
    const params = {TableName}
    const condition = []
    const values ={}
    
    //filter by name or orders

    if(nameQuery){
        condition.push("contains(customerName, :nameQuery) or contains(productName, :nameQuery)")
        values[":nameQuery"] = nameQuery
    }

    //filter by status
    if(statusQuery  && statusQuery !== "All"){
        condition.push("#statuss = :statusQuery")
        values[":statusQuery"] =statusQuery
        params.ExpressionAttributeNames = {"#statuss" :"status"}
    }

    //ket hop condition
    if(condition.length > 0){
        params.FilterExpression = condition.join(" and ")
        params.ExpressionAttributeValues = values
    }

    const data = await dynamoDbClient.send( new ScanCommand(params))
    return data.Items || []
}
    

// ============ HÀM 2: LẤY order THEO ID ============
    const getOrderById = async(orderId)=>{
        const data = await dynamoDbClient.send(
            new GetCommand({
                TableName,
                Key : {orderId}
            })
        )
        return data.Item || null
    }



// ============ HÀM 3: THÊM HOẶC CẬP NHẬT order ============
    const updateOrder = async(orderId , body, file) =>{

    //valorderIdate du lieu dau vao
        const {
            customerName,
            productName,
            category,
            quantity, 
            unitPrice,
            status,
            imageUrl, 
            
        } = body

        if(quantity <0 ) throw new Error("Số lượng phải lớn hơn 0")
        if(unitPrice < 0 ) throw new Error("Don gia phải lớn hơn 0")
        

    // Tao/cap nhat payload
        let orderData ={
        orderId : orderId  ?? Date.now().toString(),
        customerName,
        productName,
            category,
            quantity, 
            unitPrice,
            status, 
            imageUrl, 
     }
    

    //update neu da co orderId, merge voi du lieu cu 
    if(orderId){
        const existingOrder = await dynamoDbClient.send(
            new GetCommand({TableName, Key : {orderId}})
        )

        if(! existingOrder.Item) throw new Error("Không tìm thấy order  ")
        orderData = { ...existingOrder.Item, ...body}
        
    }

   //quan li hinh anh tren s3

   if(file){
    //update anh moi 
    const key = `${Date.now()}-${file.originalname}`


    await s3Client.send(
        new PutObjectCommand({
            Bucket,
            Body: file.buffer,
            Key : key,
            ContentType: file.mimetype
        })
     )
    
       //xoa anh cu neu co
       if(orderData.imageUrl){
        const oldKey = orderData.imageUrl.split("/").pop()
        await s3Client.send(
            new DeleteObjectCommand({
                Bucket,
                Key : oldKey
            })
        )
       }
    
       //cap nhat url moi
       orderData.imageUrl =`https://${Bucket}.s3.amazonaws.com/${key}`
   }

   // ===== BƯỚC 5: LƯU VÀO DYNAMODB =====
   await dynamoDbClient.send(
    new PutCommand({
        TableName,
        Item: orderData
    })
   )
    }



    // ===== Ham 4: xoa order ====
    const deleteOrderById = async (orderId)=>{
        //lay ve truoc khi xoa
        const data = await dynamoDbClient.send(
            new GetCommand({TableName,
                Key : {orderId}
            })
        )

        //xoa hinh anh tu s3
        if(data.Item?.imageUrl){
            const key = data.Item.imageUrl.split("/").pop()
            await s3Client.send(
                new DeleteObjectCommand({
                    Bucket,
                    Key : key 
                })
            )
        }   

        //xoa ve tu dynamodb
        await dynamoDbClient.send(
            new   DeleteCommand({
                TableName,
                Key :{orderId}
            })
        )
    }

    module.exports = {
        getAllOrders,
        getOrderById,
        updateOrder,
        deleteOrderById
    }

    