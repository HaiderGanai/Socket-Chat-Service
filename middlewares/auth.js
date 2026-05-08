var Utils = require('../utils');

module.exports = async (req, res, next) => {
    if (!req.headers || !req.headers.authorization) {
        console.log("Token Missing:", new Date(), req.path);
        return res.status(401).send({ code: 'FAILED', message: 'Token Missing' });
    }

    const parts = req.headers.authorization.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
        return res.status(401).send({ code: 'FAILED', message: 'Invalid Token' });
    }

    const token = parts[1];

    Utils.JwtService.verify(token, async (error, session) => {
        if (error) {
            console.log("Token Expired:", new Date(), req.path, token, error);
            return res.status(401).send({ code: 'FAILED', message: 'Session Expired' });
        }

        let mainId;
        try {
            mainId = Utils.HashService.decrypt(session.id)
        } catch (error) {
            console.log('Failed to decryt ID:', error)
            return res.status(401).send({ code: 'FAILED', message: 'Invalid ID' })
        }
        req.user = {
            mainId: mainId
        };
       
        next();
    });
};
