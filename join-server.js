const joinapi = require("./js/joinapi");
const http = require("http");
const url = require("url");
const gcm = require("./js/gcm");
const IpGetter = require("./js/ipgetter");

const EventEmitter = require('events');
class CommandEmitter extends EventEmitter {}
var LocalStorage = require("node-localstorage").LocalStorage
var localStorage = new LocalStorage('./joinserver');
const eventEmitter = new CommandEmitter();

module.exports = function(RED) {
    function JoinServerNode(config) {
        RED.nodes.createNode(this, config);
        var node = this;
        node.config = config;
        this.events = eventEmitter;
        this.port = config.port;
        node.log(`Starting server on port ${this.port}...`);

        node.reportCommand = command => {
            if (!command) return;
            node.events.emit('command', command);
        };

        const app = http.createServer((request, response) => {
            // Set CORS headers
            response.setHeader('Access-Control-Allow-Origin', '*');
            response.setHeader('Access-Control-Request-Method', '*');
            response.setHeader('Access-Control-Allow-Methods', 'OPTIONS, GET');
            response.setHeader('Access-Control-Allow-Headers', '*');
            if (request.method === 'OPTIONS') {
                response.writeHead(200);
                response.end();
                return;
            }

            var query = url.parse(request.url, true).query;
            if (query) {
                node.reportCommand(query.message);
            }
            if (request.method == "POST") {
                let body = [];
                request.on('data', (chunk) => {
                    body.push(chunk);
                }).on('end', () => {
                    var gcmRaw = Buffer.concat(body).toString();
                    node.reportCommand(gcmRaw);
                });
            }
            response.writeHead(200, { "Content-Type": "text/html" });
            response.write(`OK`);
            response.end();
        });

        app.on('error', e => node.log(`Error starting server: ${e}`));
        app.listen(Number.parseInt(this.port));
        this.on('close', () => {
            app.close();
        });

        var joinConfig = RED.nodes.getNode(node.config.joinConfig);
        if (joinConfig && joinConfig.register) {
            node.log(`Sending Registration ${joinConfig.deviceName}`);
            sendRegistration(node);
        }
    }

    async function sendRegistration(node) {
        try {
            var globalContext = node.context().global;
            var config = node.config;
            var joinConfig = RED.nodes.getNode(config.joinConfig);

            if (!joinConfig) {
                return node.log(`Can't register device. User has not configured Join yet`);
            }

            node.log(`Saved device Name: ${joinConfig.credentials.deviceName}`);

            var ips = await new IpGetter(node.credentials.localIp, node.credentials.publicIp, node).getIps();

            // ✅ Sécurisation des IPs
            let localIp = ips.localIp || "127.0.0.1";
            let publicIp = ips.publicIp;
            if (!publicIp || publicIp === "unknown") {
                node.warn("Public IP not available, using local IP instead");
                publicIp = localIp;
            }

            var lastIps = globalContext.get("lastIps");
            var lastLocalIp = null;
            var lastPublicIp = null;
            if (lastIps) {
                lastIps = JSON.parse(lastIps);
                lastLocalIp = lastIps.localIp;
                lastPublicIp = lastIps.publicIp;
            }

            var existingDeviceId = globalContext.get("joindeviceid");
            node.deviceId = existingDeviceId;

            if (lastLocalIp == localIp && lastPublicIp == publicIp) {
                node.log("Not registering device because IPs are the same.");
                return;
            }

            existingDeviceId = localStorage.getItem('deviceId');
            var options = {
                "apikey": joinConfig.credentials.apikey,
                "deviceName": joinConfig.credentials.deviceName,
                "port": config.port,
                "localIp": localIp,
                "publicIp": publicIp
            };
            if (existingDeviceId) {
                options.deviceId = existingDeviceId;
            }

            node.log(`Sending registration: ${JSON.stringify(options)}`);

            joinapi.registerInJoinServer(node, options)
                .then(deviceId => {
                    if (!deviceId) return;
                    globalContext.set("joindeviceid", deviceId);
                    globalContext.set("lastIps", JSON.stringify({ localIp, publicIp }));
                    localStorage.setItem('deviceId', deviceId);
                    node.deviceId = deviceId;
                })
                .catch(err => {
                    node.error("Error registering in Join server: " + err);
                });

        } catch (err) {
            node.error("sendRegistration failed: " + err);
        }
    }

    RED.nodes.registerType("join-server", JoinServerNode, {
        credentials: {
            publicIp: { type: "text", value: "", required: false },
            localIp: { type: "text", value: "", required: false }
        }
    });
}

