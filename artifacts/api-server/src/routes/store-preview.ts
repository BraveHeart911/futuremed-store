import { Router } from "express";
import { createProductsRouter } from "./products";
import { createCategoriesRouter } from "./categories";
import { pool } from "@workspace/db";

/** Mounted only inside the server-authorized /admin namespace. No mutable preview endpoints exist. */
const router=Router();
router.use((_req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");res.setHeader("Vary","Cookie");
  res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");next();
});
router.use(createProductsRouter(true));
router.use(createCategoriesRouter(true));
router.get("/catalog-filters",async(req,res):Promise<void>=>{
  try {
    const [brands,makers,models]=await Promise.all([
      pool.query("SELECT DISTINCT product_manufacturer name FROM products WHERE status='draft' AND product_manufacturer IS NOT NULL AND identity_review IS NULL ORDER BY 1"),
      pool.query(`SELECT DISTINCT dmf.id,dmf.name_en AS "nameEn",dmf.name_ar AS "nameAr" FROM product_compatibility pc JOIN products p ON p.id=pc.product_id AND p.status='draft' JOIN device_models dm ON dm.id=pc.model_id JOIN device_manufacturers dmf ON dmf.id=dm.manufacturer_id WHERE pc.state='verified' ORDER BY 2`),
      pool.query(`SELECT DISTINCT dm.id,dm.manufacturer_id AS "manufacturerId",dm.name_en AS "nameEn",dm.name_ar AS "nameAr" FROM product_compatibility pc JOIN products p ON p.id=pc.product_id AND p.status='draft' JOIN device_models dm ON dm.id=pc.model_id WHERE pc.state='verified' ORDER BY 3`),
    ]);
    res.json({productManufacturers:brands.rows.map(r=>r.name),deviceManufacturers:makers.rows,deviceModels:models.rows});
  }catch(error){req.log.error({error},"Preview filters failed");res.status(500).json({error:"Preview filters unavailable"});}
});
export default router;
