var mongoose = require("mongoose");

module.exports = {
  connect: (cb) => {
    mongoose.set("strictQuery", false);
    mongoose.connect(process.env.MONGODB_URL);
    var db = mongoose.connection;
    db.on("error", () => {
      console.error.bind(console, "MongoDb connection error.");
      return cb(false);
    });
    console.log("Connected to db!");
    return cb(true);
  },
};
