import crypto from "crypto";

export function createLegacyId() {
    const timestamp = Math.floor(Date.now() / 1000)
        .toString(16)
        .padStart(8, "0");
    return `${timestamp}${crypto.randomBytes(8).toString("hex")}`.slice(0, 24);
}

export function attachLegacyIdHook(model) {
    model.beforeValidate((record) => {
        if (!record.id) {
            record.id = createLegacyId();
        }
    });
}
