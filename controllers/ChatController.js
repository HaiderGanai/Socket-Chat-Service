const models = require("../models");
const auth = require("../middlewares/auth");
const axios = require("axios");
const utils = require("../utils");
const apiResponse = utils.ApiResponse;
  
exports.getConversations = [
    auth,
    async (req, res) => {
      try {
        let { limit, skip, lastDate } = req.query;
        skip = skip ? parseInt(skip) : 0;
        limit = limit ? parseInt(limit) : 10;
        const query = lastDate ? { lastMessageDate: { $lt: new Date(lastDate) }, users: req.user.mainId, isBlocked: {$ne: true} } : {users: req.user.mainId, isBlocked: {$ne: true}};
        
        let conversations = await models.Conversation.aggregate([
          { $match: query },
          {
            $lookup: {
              from: "users",
              localField: "users",
              foreignField: "mainId",
              as: "users"
            }
          },
          {
            $lookup: {
              from: "messages",
              localField: "lastMessage",
              foreignField: "_id",
              as: "lastMessage"
            }
          },
          {
            $unwind: {
              path: "$lastMessage",
              preserveNullAndEmptyArrays: true
            }
          },
          { $sort: { lastMessageDate: -1 } },
          { $skip: skip },
          { $limit: limit }
        ]);

        // Extract other users and their IDs in a single pass
        const conversationData = conversations.map(conversation => {
          const otherUser = conversation.users.find(u => u.mainId.toString() !== req.user.mainId.toString());
          return { conversation, otherUser };
        }).filter(item => item.otherUser);

        const otherUserIds = conversationData.map(item => item.otherUser.mainId);

        // Get user details from API
        let userDetailsMap = {};
        if(otherUserIds.length > 0) {
          const userDetails = await axios.post("http://localhost:3000/auth/users-by-ids", { myId: req.user.mainId, userIds: otherUserIds });
          if(userDetails.data && Array.isArray(userDetails.data)){
            userDetailsMap = userDetails.data.reduce((map, user) => {
              map[String(user.id)] = user;
              return map;
            }, {});
          }
        }

        // Get all unread counts in a single aggregation query
        const unreadCounts = await models.Message.aggregate([
          {
            $match: {
              status: { $ne: "seen" },
              sentTo: req.user.mainId,
              sentBy: { $in: otherUserIds }
            }
          },
          {
            $group: {
              _id: "$sentBy",
              count: { $sum: 1 }
            }
          }
        ]);

        // Create a map for quick lookup
        const unreadCountMap = unreadCounts.reduce((map, item) => {
          map[String(item._id)] = item.count;
          return map;
        }, {});

        // Build final conversations with unread counts
        // Only include conversations where user exists in API response
        const finalConversation = conversationData
          .map(({ conversation, otherUser }) => {
            const otherUserId = String(otherUser.mainId);
            const userDetails = userDetailsMap[otherUserId];

            if(!userDetails) return null;

            const unreadCount = unreadCountMap[otherUserId] || 0;

            // Get main image from filtered images array
            const profilePicture = userDetails.images && userDetails.images.length > 0
              ? userDetails.images[0].url
              : userDetails.profilePicture;

            return {
              userId: otherUser.mainId,
              conversation: conversation._id,
              name: userDetails.nick_name || userDetails.full_name,
              isPremiumUser: userDetails.isPremiumUser,
              profilePicture: profilePicture,
              blur_images: userDetails.blur_images || false,
              lastMessage: conversation.lastMessage,
              totalUnreadCount: unreadCount,
              isOnline: otherUser.isOnline
            };
          })
          .filter(Boolean);

        finalConversation.sort(
          (a, b) => {
            const dateA = a.lastMessage?.date ? new Date(a.lastMessage.date) : new Date(0);
            const dateB = b.lastMessage?.date ? new Date(b.lastMessage.date) : new Date(0);
            return dateB - dateA;
          }
        );
        return apiResponse.successResponseWithData(res, "Conversation fetched successfully", finalConversation);
      } catch (error) {
        console.error(error);
        return apiResponse.ErrorResponse(res, "Internal Server Error");
      }
    },
];

async function readMessage(id, userId, io){
  let unseenMessages = await models.Message.find({conversation: id, sentTo: userId, status: {$ne: "seen"}}).lean().exec();
  if(unseenMessages.length > 0){
    let messageIds = unseenMessages.map(msg => msg._id);
    await models.Message.updateMany({conversation: id, sentTo: userId, status: {$ne: "seen"}}, {status: "seen"}).lean().exec();
    const listenId = `messageStatus_${unseenMessages[0].sentBy}${unseenMessages[0].sentTo}`;
    io.emit(listenId, { messageIds: messageIds, status: "seen" });
  }
}
  
exports.getFullChat = [
    auth,
    async (req, res) => {
      try {
        let io = req.app.get("io");
        let id = req.params.id;
        let type = req.query.type || "conversation";
        if(!id) return apiResponse.validationError(res, "Conversation id is missing");

        let {limit, skip, lastId} = req.query;
        console.log("Get full chat for conversation id:", id);
        let query = {};
        if(type === "conversation"){
          query.conversation = id;
        }
        else if(type === "user"){
          query.$or = [{sentBy: id, sentTo: req.user.mainId}, {sentBy: req.user.mainId, sentTo: id}];
        }

        if (lastId) {
          query._id = { $lt: lastId };
        }

        query.deletedBy = {$nin: [req.user.mainId]};

        skip = skip ? parseInt(skip) : 0;
        limit = limit ? parseInt(limit) : 10;

        let messages = await models.Message.find(query).sort({_id: -1}).limit(limit).lean().exec();

        if (messages.length > 0) {
          readMessage(messages[0].conversation, req.user.mainId, io);
        }

        let otherUserId;
        if(type === "user"){
          otherUserId = id;
        } else if(messages.length > 0){
          otherUserId = messages[0].sentBy === req.user.mainId ? messages[0].sentTo : messages[0].sentBy;
        }

        let isOnline = false;
        if(otherUserId){
          const otherUser = await models.User.findOne({mainId: otherUserId}).select("isOnline").lean().exec();
          if(otherUser) isOnline = otherUser.isOnline;
        }

        var resData = {
          status: 1,
          message: "All chat data",
          data: messages,
          isOnline: isOnline
        };
        return res.status(200).json(resData);
      } catch (error) {
        console.error(error);
        return apiResponse.ErrorResponse(res, "Internal Server Error");
      }
    },
];

exports.getMessageCount = [
  // auth,
  async (req, res) => {
    try {
      let userId = req.query.user;
      if(!userId) return apiResponse.validationError(res, "User id is missing");
     
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      let count = await models.Message.countDocuments({
        sentBy: userId,
        createdAt: { $gte: startOfDay }
      }).lean().exec();
      
      var resData = {
        status: 1,
        message: "Unread message count",
        data: { totalMessages: count }
      };
      return res.status(200).json(resData);
    } catch (error) {
      console.error(error);
      return apiResponse.ErrorResponse(res, "Internal Server Error");
    }
  },
];