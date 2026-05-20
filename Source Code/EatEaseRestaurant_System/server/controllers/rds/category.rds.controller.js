import { Op } from "sequelize";
import { rdsModels } from "../../rds/index.js";
import { toPlain, toPlainList } from "../../rds/serializers.js";

const { Category, ProductCategory } = rdsModels;

export const addCategoryController = async (req, res) => {
    try {
        const { name, description, image } = req.body;

        if (!name || !image) {
            return res.status(400).json({
                message: "Vui lÃ²ng Ä‘iá»n Ä‘áº§y Ä‘á»§ cÃ¡c trÆ°á»ng báº¯t buá»™c.",
                error: true,
                success: false,
            });
        }

        const existingCategory = await Category.findOne({
            where: { name: { [Op.like]: name } },
        });

        if (existingCategory && existingCategory.name.toLowerCase() === name.toLowerCase()) {
            return res.status(400).json({
                message: `Danh má»¥c "${name}" Ä‘Ã£ tá»“n táº¡i. Vui lÃ²ng chá»n tÃªn khÃ¡c.`,
                error: true,
                success: false,
            });
        }

        const category = await Category.create({
            name,
            image,
            description: description || "",
        });

        return res.json({
            message: "ThÃªm danh má»¥c thÃ nh cÃ´ng",
            data: toPlain(category),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getCategoryController = async (req, res) => {
    try {
        const data = await Category.findAll({
            where: { isDeleted: false },
            order: [["createdAt", "DESC"]],
        });

        return res.json({
            message: "Danh má»¥c Data",
            data: toPlainList(data),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const updateCategoryController = async (req, res) => {
    try {
        const { _id, name, description, image } = req.body;
        const category = await Category.findByPk(_id);

        if (!category) {
            return res.status(400).json({ message: "KhÃ´ng tÃ¬m tháº¥y _id", error: true, success: false });
        }

        await category.update({ name, description, image });

        return res.json({
            message: "Cáº­p nháº­t danh má»¥c thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: toPlain(category),
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const deleteCategoryController = async (req, res) => {
    try {
        const { _id } = req.body;
        const category = await Category.findByPk(_id);

        if (!category) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y danh má»¥c", error: true, success: false });
        }

        await category.update({ isDeleted: true, deletedAt: new Date() });

        return res.json({
            message: "XÃ³a danh má»¥c thÃ nh cÃ´ng",
            data: toPlain(category),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getDeletedCategoriesController = async (req, res) => {
    try {
        const data = await Category.findAll({
            where: { isDeleted: true },
            order: [["deletedAt", "DESC"]],
        });

        return res.json({
            message: "Danh má»¥c Ä‘Ã£ xÃ³a",
            data: toPlainList(data),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const restoreCategoryController = async (req, res) => {
    try {
        const { _id } = req.body;
        const category = await Category.findByPk(_id);

        if (!category) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y danh má»¥c", error: true, success: false });
        }

        if (!category.isDeleted) {
            return res.status(400).json({ message: "Danh má»¥c chÆ°a bá»‹ xÃ³a", error: true, success: false });
        }

        await category.update({ isDeleted: false, deletedAt: null });

        return res.json({
            message: "KhÃ´i phá»¥c danh má»¥c thÃ nh cÃ´ng",
            data: toPlain(category),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const hardDeleteCategoryController = async (req, res) => {
    try {
        const { _id } = req.body;
        const productCount = await ProductCategory.count({ where: { categoryId: _id } });

        if (productCount > 0) {
            return res.status(400).json({
                message: "Danh má»¥c Ä‘Ã£ Ä‘Æ°á»£c sá»­ dá»¥ng, khÃ´ng thá»ƒ xÃ³a vÄ©nh viá»…n",
                error: true,
                success: false,
            });
        }

        const category = await Category.findByPk(_id);
        if (!category) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y danh má»¥c", error: true, success: false });
        }

        await category.destroy();

        return res.json({
            message: "XÃ³a vÄ©nh viá»…n danh má»¥c thÃ nh cÃ´ng",
            data: toPlain(category),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};
