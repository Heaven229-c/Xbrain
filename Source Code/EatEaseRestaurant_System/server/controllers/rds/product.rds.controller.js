import { Op } from "sequelize";
import { rdsModels, sequelize } from "../../rds/index.js";
import { isLegacyObjectId, normalizeCategoryIds, toPlain, toPlainList } from "../../rds/serializers.js";

const {
    Category,
    Product,
    ProductCategory,
    ProductSubCategory,
    SubCategory,
} = rdsModels;

function escapeLike(text) {
    return text.replace(/[%_\\]/g, "\\$&");
}

function containsSpecialRegexChar(text) {
    return /[.*+?^${}()|[\]\\]/.test(text);
}

function serializeProduct(record) {
    const item = toPlain(record);
    item.category = toPlainList(item.Categories || []);
    item.subCategory = toPlainList(item.SubCategories || []);
    item.more_details = item.moreDetails || {};
    delete item.Categories;
    delete item.SubCategories;
    delete item.moreDetails;
    return item;
}

function buildSort(sort) {
    switch (sort) {
        case "price_asc":
            return [["price", "ASC"]];
        case "price_desc":
            return [["price", "DESC"]];
        case "name_asc":
            return [["name", "ASC"]];
        default:
            return [["createdAt", "DESC"]];
    }
}

function baseProductIncludes({ categoryIds = [], subCategoryIds = [] } = {}) {
    return [
        {
            model: Category,
            through: { attributes: [] },
            required: categoryIds.length > 0,
            where: categoryIds.length > 0 ? { id: { [Op.in]: categoryIds } } : undefined,
        },
        {
            model: SubCategory,
            through: { attributes: [] },
            required: subCategoryIds.length > 0,
            where: subCategoryIds.length > 0 ? { id: { [Op.in]: subCategoryIds } } : undefined,
        },
    ];
}

function buildWhere({ search, minPrice, maxPrice, includeDeleted = false, publishedOnly = false } = {}) {
    const where = {};

    if (!includeDeleted) {
        where.isDeleted = false;
    }

    if (publishedOnly) {
        where.publish = true;
    }

    if (search && search.trim()) {
        const safeSearch = `%${escapeLike(search.trim())}%`;
        where[Op.or] = [
            { name: { [Op.like]: safeSearch } },
            { description: { [Op.like]: safeSearch } },
        ];
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
        where.price = {};
        if (minPrice !== undefined && minPrice !== "") where.price[Op.gte] = Number(minPrice);
        if (maxPrice !== undefined && maxPrice !== "") where.price[Op.lte] = Number(maxPrice);
    }

    return where;
}

async function replaceProductLinks(productId, categoryIds, subCategoryIds, transaction) {
    await ProductCategory.destroy({ where: { productId }, transaction });
    await ProductSubCategory.destroy({ where: { productId }, transaction });

    await ProductCategory.bulkCreate(
        categoryIds.map((categoryId) => ({ productId, categoryId })),
        { ignoreDuplicates: true, transaction },
    );

    await ProductSubCategory.bulkCreate(
        subCategoryIds.map((subCategoryId) => ({ productId, subCategoryId })),
        { ignoreDuplicates: true, transaction },
    );
}

export const addProductController = async (req, res) => {
    try {
        const {
            name,
            image,
            category,
            subCategory,
            stock,
            price,
            discount,
            description,
            more_details,
            options,
        } = req.body;

        const categoryIds = normalizeCategoryIds(category);
        const subCategoryIds = normalizeCategoryIds(subCategory);

        if (!name || !image?.[0] || !categoryIds[0] || !stock || !price) {
            return res.status(400).json({
                message: "Vui lÃ²ng nháº­p Ä‘áº§y Ä‘á»§ thÃ´ng tin báº¯t buá»™c",
                error: true,
                success: false,
            });
        }

        const product = await sequelize.transaction(async (transaction) => {
            const created = await Product.create({
                name,
                image,
                stock,
                price,
                discount: discount || 0,
                description: description || "",
                moreDetails: more_details || {},
                options: options || [],
                status: Number(stock) === 0 ? "out_of_stock" : "available",
            }, { transaction });

            await replaceProductLinks(created.id, categoryIds, subCategoryIds, transaction);
            return created;
        });

        const data = await Product.findByPk(product.id, { include: baseProductIncludes() });

        return res.json({
            message: "ThÃªm sáº£n pháº©m thÃ nh cÃ´ng",
            data: serializeProduct(data),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getProductController = async (req, res) => {
    try {
        let { page = 1, limit = 10, search, minPrice, maxPrice, sort, category } = req.body;
        page = Number(page);
        limit = Number(limit);

        if (search && search.trim() && containsSpecialRegexChar(search.trim())) {
            return res.status(400).json({ message: "Tá»« khÃ³a tÃ¬m kiáº¿m khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const categoryIds = category && category !== "all" ? normalizeCategoryIds(category) : [];
        const result = await Product.findAndCountAll({
            where: buildWhere({ search, minPrice, maxPrice }),
            include: baseProductIncludes({ categoryIds }),
            order: buildSort(sort),
            offset: (page - 1) * limit,
            limit,
            distinct: true,
        });

        return res.json({
            message: "Dá»¯ liá»‡u sáº£n pháº©m",
            data: result.rows.map(serializeProduct),
            totalCount: result.count,
            totalNoPage: Math.ceil(result.count / limit),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getProductByCategory = async (request, response) => {
    try {
        let { id } = request.body;

        if (!id || (Array.isArray(id) && id.length === 0)) {
            return response.json({
                message: "Danh sÃ¡ch sáº£n pháº©m theo danh má»¥c",
                data: [],
                error: false,
                success: true,
            });
        }

        const ids = normalizeCategoryIds(id);
        const validIds = ids.filter(isLegacyObjectId);
        if (validIds.length === 0 && ids.length > 0) {
            return response.status(400).json({ message: "ID danh má»¥c khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const product = await Product.findAll({
            where: { isDeleted: false },
            include: baseProductIncludes({ categoryIds: validIds }),
            limit: 15,
        });

        return response.json({
            message: "Category Product List",
            data: product.map(serializeProduct),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getProductByCategoryAndSubCategory = async (request, response) => {
    try {
        let { categoryId, subCategoryId, page = 1, limit = 10, sort, minPrice, maxPrice } = request.body;

        if (!categoryId || !subCategoryId) {
            return response.status(400).json({
                message: "Vui lÃ²ng cung cáº¥p categoryId vÃ  subCategoryId",
                error: true,
                success: false,
            });
        }

        page = Number(page);
        limit = Number(limit);

        const categoryIds = normalizeCategoryIds(categoryId).filter(isLegacyObjectId);
        const subCategoryIds = normalizeCategoryIds(subCategoryId).filter(isLegacyObjectId);

        if (categoryIds.length === 0 || subCategoryIds.length === 0) {
            return response.status(400).json({
                message: "ID danh má»¥c hoáº·c loáº¡i sáº£n pháº©m khÃ´ng há»£p lá»‡",
                error: true,
                success: false,
            });
        }

        const result = await Product.findAndCountAll({
            where: buildWhere({ minPrice, maxPrice }),
            include: baseProductIncludes({ categoryIds, subCategoryIds }),
            order: buildSort(sort),
            offset: (page - 1) * limit,
            limit,
            distinct: true,
        });

        return response.json({
            message: "Danh sÃ¡ch sáº£n pháº©m",
            data: result.rows.map(serializeProduct),
            totalCount: result.count,
            page,
            limit,
            success: true,
            error: false,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getProductDetails = async (request, response) => {
    try {
        const { productId } = request.body;
        const product = await Product.findByPk(productId, { include: baseProductIncludes() });

        return response.json({
            message: "Chi tiáº¿t sáº£n pháº©m",
            data: serializeProduct(product),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const updateProductDetails = async (request, response) => {
    try {
        const { _id } = request.body;
        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p mÃ£ sáº£n pháº©m (_id)", error: true, success: false });
        }

        const product = await Product.findByPk(_id);
        if (!product) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y sáº£n pháº©m", error: true, success: false });
        }

        const categoryIds = request.body.category !== undefined ? normalizeCategoryIds(request.body.category) : null;
        const subCategoryIds = request.body.subCategory !== undefined ? normalizeCategoryIds(request.body.subCategory) : null;

        await sequelize.transaction(async (transaction) => {
            await product.update({
                name: request.body.name ?? product.name,
                image: request.body.image ?? product.image,
                stock: request.body.stock ?? product.stock,
                price: request.body.price ?? product.price,
                discount: request.body.discount ?? product.discount,
                description: request.body.description ?? product.description,
                moreDetails: request.body.more_details ?? product.moreDetails,
                options: request.body.options ?? product.options,
                publish: request.body.publish ?? product.publish,
                status: request.body.status ?? product.status,
                preparationTime: request.body.preparationTime ?? product.preparationTime,
                isFeatured: request.body.isFeatured ?? product.isFeatured,
            }, { transaction });

            if (categoryIds || subCategoryIds) {
                const currentCategories = categoryIds || (await ProductCategory.findAll({ where: { productId: _id }, transaction })).map((row) => row.categoryId);
                const currentSubCategories = subCategoryIds || (await ProductSubCategory.findAll({ where: { productId: _id }, transaction })).map((row) => row.subCategoryId);
                await replaceProductLinks(_id, currentCategories, currentSubCategories, transaction);
            }
        });

        return response.json({
            message: "Cáº­p nháº­t sáº£n pháº©m thÃ nh cÃ´ng",
            data: { acknowledged: true, modifiedCount: 1 },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const deleteProductDetails = async (request, response) => {
    try {
        const { _id } = request.body;
        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p mÃ£ _id", error: true, success: false });
        }

        const [modifiedCount] = await Product.update({ isDeleted: true, deletedAt: new Date() }, { where: { id: _id } });

        return response.json({
            message: "ÄÃ£ Ä‘Æ°a sáº£n pháº©m vÃ o thÃ¹ng rÃ¡c",
            error: false,
            success: true,
            data: { acknowledged: true, modifiedCount },
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getDeletedProductController = async (req, res) => {
    try {
        let { page = 1, limit = 10, search } = req.body;
        page = Number(page);
        limit = Number(limit);

        const result = await Product.findAndCountAll({
            where: { ...buildWhere({ search, includeDeleted: true }), isDeleted: true },
            include: baseProductIncludes(),
            order: [["deletedAt", "DESC"]],
            offset: (page - 1) * limit,
            limit,
            distinct: true,
        });

        return res.json({
            message: "Danh sÃ¡ch sáº£n pháº©m Ä‘Ã£ xÃ³a",
            data: result.rows.map(serializeProduct),
            totalCount: result.count,
            totalNoPage: Math.ceil(result.count / limit),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const restoreProductController = async (req, res) => {
    try {
        const { _id } = req.body;
        if (!_id) {
            return res.status(400).json({ message: "Vui lÃ²ng cung cáº¥p mÃ£ sáº£n pháº©m", error: true, success: false });
        }

        const [modifiedCount] = await Product.update({ isDeleted: false, deletedAt: null }, { where: { id: _id } });

        return res.json({
            message: "KhÃ´i phá»¥c sáº£n pháº©m thÃ nh cÃ´ng",
            data: { acknowledged: true, modifiedCount },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const hardDeleteProductController = async (req, res) => {
    try {
        const { _id } = req.body;
        if (!_id) {
            return res.status(400).json({ message: "Vui lÃ²ng cung cáº¥p mÃ£ sáº£n pháº©m", error: true, success: false });
        }

        const product = await Product.findByPk(_id);
        const deletedCount = await sequelize.transaction(async (transaction) => {
            await ProductCategory.destroy({ where: { productId: _id }, transaction });
            await ProductSubCategory.destroy({ where: { productId: _id }, transaction });
            return Product.destroy({ where: { id: _id }, transaction });
        });

        return res.json({
            message: "ÄÃ£ xÃ³a vÄ©nh viá»…n sáº£n pháº©m",
            data: { acknowledged: true, deletedCount, product: toPlain(product) },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const searchProduct = async (request, response) => {
    try {
        let { search, page = 1, limit = 12, minPrice, maxPrice, sort = "newest", category } = request.body;
        page = Number(page);
        limit = Number(limit);
        search = search?.trim();

        if (!search) {
            return response.status(400).json({ message: "Vui lÃ²ng nháº­p tá»« khÃ³a tÃ¬m kiáº¿m", error: true, success: false });
        }

        if (containsSpecialRegexChar(search)) {
            return response.status(400).json({ message: "Tá»« khÃ³a khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const categoryIds = category ? normalizeCategoryIds(category) : [];
        const result = await Product.findAndCountAll({
            where: buildWhere({ search, minPrice, maxPrice }),
            include: baseProductIncludes({ categoryIds }),
            order: buildSort(sort),
            offset: (page - 1) * limit,
            limit,
            distinct: true,
        });

        return response.json({
            message: "Káº¿t quáº£ tÃ¬m kiáº¿m",
            data: result.rows.map(serializeProduct),
            totalCount: result.count,
            totalNoPage: Math.ceil(result.count / limit),
            currentPage: page,
            success: true,
            error: false,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i server", error: true, success: false });
    }
};

export const getInitialProducts = async (req, res) => {
    try {
        let { page = 1, limit = 12, minPrice, maxPrice, sort = "newest", category } = req.body;
        page = Number(page);
        limit = Number(limit);

        const categoryIds = category ? normalizeCategoryIds(category) : [];
        const result = await Product.findAndCountAll({
            where: buildWhere({ minPrice, maxPrice, publishedOnly: true }),
            include: baseProductIncludes({ categoryIds }),
            order: buildSort(sort),
            offset: (page - 1) * limit,
            limit,
            distinct: true,
        });

        return res.json({
            message: "Láº¥y sáº£n pháº©m thÃ nh cÃ´ng",
            data: result.rows.map(serializeProduct),
            totalPage: Math.ceil(result.count / limit),
            totalCount: result.count,
            success: true,
            error: false,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Lá»—i server", error: true, success: false });
    }
};
