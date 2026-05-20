import { rdsModels } from "./index.js";
import { toPlain } from "./serializers.js";

const { User } = rdsModels;

export function serializeUser(record, { includeSensitive = false } = {}) {
    const user = toPlain(record);
    if (!user) return null;

    user.verify_email = user.verifyEmail;
    user.refresh_token = user.refreshToken;
    user.forgot_password_otp = user.forgotPasswordOtp;
    user.forgot_password_expiry = user.forgotPasswordExpiry;
    user.tierBenefits = {
        pointsMultiplier: Number(user.tierPointsMultiplier || 1),
    };

    if (user.linkedTableId) {
        user.tableId = user.linkedTableId;
    }

    if (!includeSensitive) {
        delete user.password;
        delete user.refreshToken;
        delete user.refresh_token;
        delete user.forgotPasswordOtp;
        delete user.forgot_password_otp;
        delete user.forgotPasswordExpiry;
        delete user.forgot_password_expiry;
    }

    return user;
}

export async function findRdsUserById(id, options = {}) {
    if (!id) return null;
    const user = await User.findByPk(id);
    return serializeUser(user, options);
}

export async function findRdsUserByEmail(email, options = {}) {
    if (!email) return null;
    const user = await User.findOne({ where: { email } });
    return serializeUser(user, options);
}
