var jwt = require('jsonwebtoken');

var verify = (token, cb) => {
    return jwt.verify(token, process.env.JWT_SECRET, {}, cb);
};

module.exports = {
    verify: verify
};