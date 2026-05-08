const Model = require("./models");
const moment = require("moment");
const PushNotification = require("./utils/FCM_Push_Notification");

module.exports = (io) => {
  io.on("connection", (socket) => {
    console.log("Socket Connected");

    socket.on("online", async (data) => {
      try {
        console.log("Online =>", data);
        if (!data || !data.id) {
          console.error("Invalid data for online event");
          return;
        }
        
        await Model.User.findOneAndUpdate({mainId: data.id}, {
          socketId: socket.id,
          isOnline: true,
          fcmToken: data.fcmToken
        }, {upsert: true, new: true}).exec();

        socket.broadcast.emit("user_status", {
          id: data.id,
          isOnline: true,
        });
        
      } catch (error) {
        console.error("Error in online event:", error);
      }
    });

    socket.on("logout", async (data) => {
      try {
        console.log("Offline =>", data);
        if (!data || !data.id) {
          console.error("Invalid data for logout event");
          return;
        }
        let user = await Model.User.findOne({ mainId: data.id }).lean().exec();
        if (user) {
          await Model.User.findByIdAndUpdate(user._id, {
            socketId: null,
            isOnline: false,
            fcmToken: null
          }, {upsert: true, new: true}).exec();

          socket.broadcast.emit("user_status", {
            id: data.id,
            isOnline: false,
          });
        }
      } catch (error) {
        console.error("Error in logout event:", error);
      }
    });
  
    socket.on("disconnect", async () => {
      try {
        let user = await Model.User.findOne({ socketId: socket.id }).lean().exec();
        if (user) {
          console.log("User Disconnected =>", socket.id, "User id", user._id);
          await Model.User.findByIdAndUpdate(user._id, {
            socketId: null,
            isOnline: false,
          }, {upsert: true, new: true}).exec();
            
          socket.broadcast.emit("user_status", {
            id: user.mainId,
            isOnline: false,
          });
        }
      } catch (error) {
        console.error("Error in disconnect event:", error);
      }
    });

    socket.on("sendMessage", async (message) => {
      try {
        if(message.date){
          message.date = moment.utc(message.date);
        } else{
          message.date = moment.utc();
        }

        console.log("Send Message =>", message);
        let query = {users: {$all: [message.sentBy, message.sentTo]}};
        if (!message.conversation) {
          let conversation = await Model.Conversation.findOne(query).lean().exec();

          if (!conversation) {
            conversation = await new Model.Conversation({users: [message.sentBy, message.sentTo]}).save();
          }

          message.conversation = conversation._id;
        }

        let user = await Model.User.findOne({mainId: message.sentTo}).lean().exec();
        if(user && user.isOnline){
          message.status = "delivered";
        }

        let newMessage = await new Model.Message(message).save();
        
        let listenId1 = `newMessage_${message.sentTo}${message.sentBy}`;
        let listenId2 = `newMessage_${message.sentBy}${message.sentTo}`;

        console.log(listenId1);
        console.log(listenId2);

        message._id = newMessage._id;

        io.emit(listenId1, message);
        io.emit(listenId2, message);

        await Model.Conversation.findOneAndUpdate(
          { _id: message.conversation },
          { lastMessage: newMessage._id, lastMessageDate: message.date}
        ).exec();
        
        let otherUser = await Model.User.findOne({mainId: message.sentBy}).lean().exec();
        const unreadCount = await Model.Message.countDocuments({
          status: { $ne: "seen" },
          sentTo: message.sentTo,
          sentBy: message.sentBy,
        }).exec();

        let notification = {
          token: user ? user.fcmToken : null,
          notification: {
            title: `${message.senderName || "Someone"} has sent you a message`,
            body: message.message
          },
          data: {
            contentType: "Message",
            userId: message.sentBy,
            conversation: message.conversation.toString(),
            messageId: newMessage._id.toString(),
            totalUnreadCount: unreadCount.toString(),
            isOnline: otherUser ? otherUser.isOnline.toString() : "false",
            senderName: message.senderName || "Someone",
            senderImage: message.senderImage || "",
            blur_images: message.blur_images ? message.blur_images.toString() : "false",
          }
        };
        
        console.log("Notification =>", user);
        if(user && user.isOnline){
          io.emit("conversation_"+user.mainId, {
            notification: {
              title: `${message.senderName || "Someone"} has sent you a message`,
              body:  message.message,
            },
            data: {
              contentType: "Message",
              userId: message.sentBy,
              conversation: message.conversation.toString(),
              messageId: newMessage._id.toString(),
              totalUnreadCount: unreadCount.toString(),
              isOnline: otherUser ? otherUser.isOnline.toString() : "false",
              senderName: message.senderName || "Someone",
              senderImage: message.senderImage || "",
              blur_images: message.blur_images ? message.blur_images.toString() : "false",
              badge: "1"
            }
          });
          console.log("conversation_", user.mainId);
        }
        else{
          if(user && user.fcmToken){
            // Send Push Notification
            try {
              await PushNotification.send(notification);
            } catch (notificationError) {
              console.error("Failed to send push notification:", notificationError);
            }
          }
        }
      } catch (error) {
        console.log(error);
        console.log("some thing went wrong");
      }
    });

    socket.on("messageSeen", async (body) => {
      try {
        let { messageIds, myId } = body;
        console.log("Message Seen =>", body);
        if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) {
          console.error("Invalid messageIds for messageSeen event");
          return;
        }
        await Model.Message.updateMany(
          { _id: { $in: messageIds } },
          { $set: { status: "seen" } }
        ).exec();

        let message = await Model.Message.findOne({_id: messageIds[0]}, "sentBy sentTo").lean().exec()
         
        if (message && message.sentBy && myId && myId.toString() !== message.sentBy.toString()) {
          const listenId = `messageStatus_${message.sentBy}${message.sentTo}`;
          io.emit(listenId, { messageIds: messageIds, status: "seen" });
        }
      } catch (error) {
        console.error("Error in messageSeen event:", error);
      }
    });
  });
};