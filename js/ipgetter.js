const ip = require("ip");
const web = require("./web");

module.exports = class IpGetter {
    constructor(overrideLocal, overridePublic, logger) {
        this.overrideLocal = overrideLocal;
        this.overridePublic = overridePublic;
        this.logger = logger;
    }

    getIps() {
        return (this.overridePublic
            ? Promise.resolve(this.overridePublic)
            : web.get("http://httpbin.org/ip")
                .then(result => result.origin)
                .catch(error => {
                    this.logger && this.logger.error("Failed to get public IP: " + error);
                    return null;
                })
        )
        .then(publicIp => {
            var localIp = this.overrideLocal || ip.address();

            // ✅ Ajout d'une vérification pour éviter le crash
            if (publicIp) {
                const indexOfComma = publicIp.indexOf(",");
                this.logger && this.logger.log("Comma: " + indexOfComma);
                if (indexOfComma > 0) {
                    publicIp = publicIp.substring(0, indexOfComma);
                }
            } else {
                this.logger && this.logger.warn("No public IP found, setting to 'unknown'");
                publicIp = "unknown";
            }

            return { "localIp": localIp, "publicIp": publicIp };
        });
    }
}

