const express = require("express");
const router = express.Router();
var Controller = require("../controllers/ChatController");

router.route("/chat/conversations").get(Controller.getConversations);
router.route("/chat/all/:id").get(Controller.getFullChat);
router.route("/chat/count").get(Controller.getMessageCount);

module.exports = router;
