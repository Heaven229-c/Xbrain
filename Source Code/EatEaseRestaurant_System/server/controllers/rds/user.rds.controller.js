import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import { rdsModels } from "../../rds/index.js";
import { serializeUser } from "../../rds/userMapper.js";
import generatedAccessToken from "../../utils/generatedAccessToken.js";

const { LoyaltyTransaction, User } = rdsModels;

const cookiesOption = {
    httpOnly: true,
    secure: true,
    sameSite: "None",
};

async function generatedRdsRefreshToken(userId) {
    const token = jwt.sign(
        { id: userId },
        process.env.SECRET_KEY_REFRESH_TOKEN,
        { expiresIn: "7d" },
    );
    await User.update({ refreshToken: token }, { where: { id: userId } });
    return token;
}

function tierFor(points) {
    if (points >= 4000) return { tierLevel: "diamond", tierPointsMultiplier: 2.0 };
    if (points >= 1500) return { tierLevel: "gold", tierPointsMultiplier: 1.5 };
    if (points >= 300) return { tierLevel: "silver", tierPointsMultiplier: 1.2 };
    return { tierLevel: "bronze", tierPointsMultiplier: 1.0 };
}

export async function registerUserController(req, res) {
    try {
        const { name, email, password, mobile } = req.body;

        if (!name || !email || !password || !mobile) {
            return res.status(400).json({
                message: "Vui lÃ²ng nháº­p cÃ¡c trÆ°á»ng báº¯t buá»™c",
                error: true,
                success: false,
            });
        }

        const user = await User.findOne({ where: { email } });
        if (user) {
            return res.json({ message: "Email Ä‘Ã£ tá»“n táº¡i", error: true, success: false });
        }

        const salt = await bcryptjs.genSalt(10);
        const hashPassword = await bcryptjs.hash(password, salt);

        const saved = await User.create({
            name,
            email,
            password: hashPassword,
            mobile,
        });

        return res.json({
            message: "ÄÄƒng kÃ½ thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: serializeUser(saved),
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function verifyEmailController(req, res) {
    try {
        const { code } = req.body;
        const user = await User.findByPk(code);

        if (!user) {
            return res.status(400).json({ message: "MÃ£ khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        await user.update({ verifyEmail: true });

        return res.json({ message: "XÃ¡c nháº­n email thÃ nh cÃ´ng", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: true });
    }
}

export async function loginController(req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Vui lÃ²ng nháº­p email, máº­t kháº©u", error: true, success: false });
        }

        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(400).json({ message: "Sai email hoáº·c máº­t kháº©u.", error: true, success: false });
        }

        if (user.status !== "Active") {
            return res.status(400).json({ message: "LiÃªn há»‡ Admin", error: true, success: false });
        }

        if (!user.password) {
            return res.status(400).json({
                message: "TÃ i khoáº£n nÃ y Ä‘Æ°á»£c Ä‘Äƒng kÃ½ báº±ng Google. Vui lÃ²ng Ä‘Äƒng nháº­p báº±ng Google.",
                error: true,
                success: false,
            });
        }

        const checkPassword = await bcryptjs.compare(password, user.password);
        if (!checkPassword) {
            return res.status(400).json({ message: "Sai email hoáº·c máº­t kháº©u.", error: true, success: false });
        }

        const accessToken = await generatedAccessToken(user.id);
        const refreshToken = await generatedRdsRefreshToken(user.id);

        await user.update({ lastLoginDate: new Date() });

        res.cookie("accessToken", accessToken, cookiesOption);
        res.cookie("refreshToken", refreshToken, cookiesOption);

        return res.json({
            message: "ÄÄƒng nháº­p thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: { accessToken, refreshToken },
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function logoutController(req, res) {
    try {
        res.clearCookie("accessToken", cookiesOption);
        res.clearCookie("refreshToken", cookiesOption);

        await User.update({ refreshToken: "" }, { where: { id: req.userId } });

        return res.json({ message: "ÄÄƒng xuáº¥t thÃ nh cÃ´ng", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function refreshTokenController(req, res) {
    try {
        const refreshToken = req?.headers?.authorization?.split(" ")[1] || req.cookies?.refreshToken;
        if (!refreshToken) {
            return res.status(400).json({ message: "Token khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const verifyToken = jwt.verify(refreshToken, process.env.SECRET_KEY_REFRESH_TOKEN);
        const userId = verifyToken?.id || verifyToken?._id;
        const user = await User.findByPk(userId);

        if (!user || user.refreshToken !== refreshToken) {
            return res.status(400).json({ message: "Token khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const newAccessToken = await generatedAccessToken(userId);

        return res.json({
            message: "Token má»›i Ä‘Ã£ Ä‘Æ°á»£c táº¡o",
            error: false,
            success: true,
            data: { accessToken: newAccessToken },
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function userDetails(req, res) {
    try {
        const user = await User.findByPk(req.userId);
        if (!user) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y ngÆ°á»i dÃ¹ng", error: true, success: false });
        }

        if (user.role === "CUSTOMER") {
            const nextTier = tierFor(user.tierPoints || 0);
            if (nextTier.tierLevel !== user.tierLevel) {
                await user.update(nextTier);
            }
        }

        return res.json({
            message: "Chi tiáº¿t ngÆ°á»i dÃ¹ng",
            data: serializeUser(user),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: "CÃ³ lá»—i xáº£y ra", error: true, success: false });
    }
}

export async function userPoints(req, res) {
    try {
        const user = await User.findByPk(req.userId);
        return res.json({
            message: "Äiá»ƒm ngÆ°á»i dÃ¹ng",
            data: serializeUser(user),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: "CÃ³ lá»—i xáº£y ra", error: true, success: false });
    }
}

export async function updateUserDetails(req, res) {
    try {
        const allowed = ["name", "mobile", "avatar"];
        const payload = {};
        for (const key of allowed) {
            if (req.body[key] !== undefined) payload[key] = req.body[key];
        }

        await User.update(payload, { where: { id: req.userId } });
        const user = await User.findByPk(req.userId);

        return res.json({
            message: "Cáº­p nháº­t thÃ´ng tin thÃ nh cÃ´ng",
            data: serializeUser(user),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function verifyPassword(req, res) {
    try {
        const { password } = req.body;
        const user = await User.findByPk(req.userId);
        const valid = user?.password ? await bcryptjs.compare(password, user.password) : false;

        return res.json({
            message: valid ? "Máº­t kháº©u há»£p lá»‡" : "Máº­t kháº©u khÃ´ng há»£p lá»‡",
            error: !valid,
            success: valid,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function changePassword(req, res) {
    try {
        const { oldPassword, newPassword } = req.body;
        const user = await User.findByPk(req.userId);

        if (!user?.password || !(await bcryptjs.compare(oldPassword, user.password))) {
            return res.status(400).json({ message: "Máº­t kháº©u cÅ© khÃ´ng Ä‘Ãºng", error: true, success: false });
        }

        const salt = await bcryptjs.genSalt(10);
        const hashPassword = await bcryptjs.hash(newPassword, salt);
        await user.update({ password: hashPassword });

        return res.json({ message: "Äá»•i máº­t kháº©u thÃ nh cÃ´ng", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getAdminUsers(req, res) {
    try {
        const users = await User.findAll({
            where: { isDeleted: false },
            order: [["createdAt", "DESC"]],
        });

        return res.status(200).json({
            message: "Láº¥y danh sÃ¡ch ngÆ°á»i dÃ¹ng thÃ nh cÃ´ng",
            data: users.map((user) => serializeUser(user)),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function createAdminUser(req, res) {
    try {
        const { name, email, password, role } = req.body;
        if (!name || !email || !password || !role) {
            return res.status(400).json({ message: "Vui lÃ²ng nháº­p Ä‘áº§y Ä‘á»§ thÃ´ng tin", error: true, success: false });
        }

        const userExists = await User.findOne({ where: { email } });
        if (userExists) {
            return res.status(400).json({ message: "Email nÃ y Ä‘Ã£ Ä‘Æ°á»£c sá»­ dá»¥ng", error: true, success: false });
        }

        const salt = await bcryptjs.genSalt(10);
        const hashPassword = await bcryptjs.hash(password, salt);
        const user = await User.create({ name, email, password: hashPassword, role, status: "Active", verifyEmail: true });

        return res.status(200).json({
            message: "Táº¡o tÃ i khoáº£n thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: serializeUser(user),
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function updateAdminUser(req, res) {
    try {
        const { id } = req.params;
        const { name, role, status } = req.body;
        const user = await User.findByPk(id);

        if (!user) {
            return res.status(404).json({ message: "TÃ i khoáº£n khÃ´ng tá»“n táº¡i", error: true, success: false });
        }

        if (req.userId === id && role && role !== "ADMIN") {
            return res.status(400).json({ message: "Báº¡n khÃ´ng thá»ƒ tá»± háº¡ cáº¥p quyá»n quáº£n trá»‹ cá»§a chÃ­nh mÃ¬nh", error: true, success: false });
        }

        if (req.userId === id && status === "Inactive") {
            return res.status(400).json({ message: "Báº¡n khÃ´ng thá»ƒ tá»± khÃ³a tÃ i khoáº£n cá»§a chÃ­nh mÃ¬nh", error: true, success: false });
        }

        await user.update({
            ...(name && { name }),
            ...(role && { role }),
            ...(status && { status }),
        });

        return res.status(200).json({
            message: "Cáº­p nháº­t tÃ i khoáº£n thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: serializeUser(user),
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getDeletedAdminUsers(req, res) {
    try {
        const users = await User.findAll({
            where: { isDeleted: true },
            order: [["deletedAt", "DESC"]],
        });

        return res.status(200).json({
            message: "Láº¥y danh sÃ¡ch ngÆ°á»i dÃ¹ng Ä‘Ã£ xÃ³a thÃ nh cÃ´ng",
            data: users.map((user) => serializeUser(user)),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function softDeleteAdminUser(req, res) {
    try {
        const { id } = req.params;
        if (req.userId === id) {
            return res.status(400).json({ message: "Báº¡n khÃ´ng thá»ƒ tá»± xÃ³a tÃ i khoáº£n cá»§a chÃ­nh mÃ¬nh", error: true, success: false });
        }

        const user = await User.findByPk(id);
        if (!user) {
            return res.status(404).json({ message: "TÃ i khoáº£n khÃ´ng tá»“n táº¡i", error: true, success: false });
        }

        await user.update({ isDeleted: true, deletedAt: new Date(), status: "Inactive" });
        return res.status(200).json({ message: "ÄÃ£ Ä‘Æ°a tÃ i khoáº£n vÃ o thÃ¹ng rÃ¡c", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function restoreAdminUser(req, res) {
    try {
        const { id } = req.params;
        const user = await User.findByPk(id);
        if (!user) {
            return res.status(404).json({ message: "TÃ i khoáº£n khÃ´ng tá»“n táº¡i", error: true, success: false });
        }

        await user.update({ isDeleted: false, deletedAt: null, status: "Active" });
        return res.status(200).json({ message: "KhÃ´i phá»¥c tÃ i khoáº£n thÃ nh cÃ´ng", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function hardDeleteAdminUser(req, res) {
    try {
        const { id } = req.params;
        if (req.userId === id) {
            return res.status(400).json({ message: "Báº¡n khÃ´ng thá»ƒ tá»± xÃ³a vÄ©nh viá»…n tÃ i khoáº£n cá»§a chÃ­nh mÃ¬nh", error: true, success: false });
        }

        const deletedCount = await User.destroy({ where: { id } });
        if (!deletedCount) {
            return res.status(404).json({ message: "TÃ i khoáº£n khÃ´ng tá»“n táº¡i", error: true, success: false });
        }

        return res.status(200).json({ message: "ÄÃ£ xÃ³a vÄ©nh viá»…n tÃ i khoáº£n", error: false, success: true });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getLoyaltyHistory(req, res) {
    try {
        const history = await LoyaltyTransaction.findAll({
            where: { userId: req.userId },
            order: [["createdAt", "DESC"]],
            limit: 20,
        });

        return res.json({
            message: "Lá»‹ch sá»­ Ä‘iá»ƒm thÆ°á»Ÿng",
            data: history.map((row) => ({ _id: row.id, ...row.toJSON() })),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getCustomerAnalytics(req, res) {
    try {
        const [totalCustomers, activeCustomers, deletedCustomers] = await Promise.all([
            User.count({ where: { role: "CUSTOMER" } }),
            User.count({ where: { role: "CUSTOMER", status: "Active", isDeleted: false } }),
            User.count({ where: { role: "CUSTOMER", isDeleted: true } }),
        ]);

        return res.json({
            message: "Customer analytics",
            data: { totalCustomers, activeCustomers, deletedCustomers },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function forgotPasswordController(req, res) {
    return res.status(501).json({ message: "RDS forgot password flow is not migrated yet", error: true, success: false });
}

export async function verifyForgotPasswordOtp(req, res) {
    return res.status(501).json({ message: "RDS forgot password flow is not migrated yet", error: true, success: false });
}

export async function resetPassword(req, res) {
    return res.status(501).json({ message: "RDS forgot password flow is not migrated yet", error: true, success: false });
}

export async function uploadAvatar(req, res) {
    return res.status(501).json({ message: "RDS avatar upload is not migrated yet", error: true, success: false });
}

export async function googleLoginController(req, res) {
    return res.status(501).json({ message: "RDS Google login is not migrated yet", error: true, success: false });
}

export async function facebookLoginController(req, res) {
    return res.status(501).json({ message: "RDS Facebook login is not migrated yet", error: true, success: false });
}
