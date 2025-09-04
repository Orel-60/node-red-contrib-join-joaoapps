const web = require("./web");
const USE_LOCAL_SERVER = false;
const JOIN_SERVER_LOCAL = "http://localhost:8080";
const JOIN_SERVER = "https://joinjoaomgcd.appspot.com";
const JOIN_BASE_URL = `${USE_LOCAL_SERVER ? JOIN_SERVER_LOCAL : JOIN_SERVER}/_ah/api/`;

module.exports = {
    // options: apikey, deviceName, port,
    registerInJoinServer: function (node, options) {
        try {
            let publicIp = options.publicIp;
            let localIp = options.localIp;

            // ✅ fallback si IPs invalides
            if (!localIp || localIp === "unknown") {
                node.warn("Local IP missing or invalid, defaulting to 127.0.0.1");
                localIp = "127.0.0.1";
            }
            if (!publicIp || publicIp === "unknown") {
                node.warn("Public IP missing or invalid, falling back to local IP");
                publicIp = localIp;
            }

            const registration = {
                "apikey": options.apikey,
                "regId": `${publicIp}:${options.port}`,
                "regId2": `${localIp}:${options.port}`,
                "deviceName": options.deviceName,
                "deviceType": 13
            };

            if (options.deviceId) {
                registration.deviceId = options.deviceId;
            }

            return web.post(`${JOIN_BASE_URL}registration/v1/registerDevice/`, registration, node)
                .then(result => {
                    if (!result.success) {
                        node.error("Join server registration failed: " + result.errorMessage);
                        return null;
                    }
                    node.log(`Registered device: ${result.deviceId}: ${result.errorMessage}`);
                    return result.deviceId;
                })
                .catch(error => {
                    node.error("Error contacting Join server: " + error);
                    return null;
                });
        } catch (err) {
            node.error("registerInJoinServer failed: " + err);
            return Promise.resolve(null);
        }
    },

    sendPush: function (push) {
        return web.post(`${JOIN_BASE_URL}messaging/v1/sendPush`, push)
            .catch(err => {
                console.error("sendPush error: " + err);
                return null;
            });
    },

    listDevices: function (apikey) {
        return web.get(`${JOIN_BASE_URL}registration/v1/listDevices/?apikey=${apikey}`)
            .catch(err => {
                console.error("listDevices error: " + err);
                return null;
            });
    }
}

