import { Router, type IRouter } from "express";
import healthRouter from "./health";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import cartRouter from "./cart";
import ordersRouter from "./orders";
import quotesRouter from "./quotes";
import adminRouter from "./admin";
import dashboardRouter from "./dashboard";
import offersRouter from "./offers";
import adminMerchandisingRouter from "./admin-merchandising";
import adminAuthRouter from "./admin-auth";
import maintenanceRouter from "./maintenance";
import adminOperationsRouter from "./admin-operations";
import commerceRouter from "./commerce";
import adminCommerceRouter from "./admin-commerce";
import adminRecordsRouter from "./admin-records";
import mediaFilesRouter from "./media-files";
import { requireAdmin } from "../lib/admin-security";
import storePreviewRouter from "./store-preview";
import catalogMediaRouter from "./catalog-media";

const router: IRouter = Router();
router.use("/admin-auth", adminAuthRouter);
// Gate entire namespaces, including endpoints introduced in future modules.
router.use("/admin", requireAdmin);
router.use("/dashboard", requireAdmin);
router.use("/admin/store-preview", storePreviewRouter);
router.use(catalogMediaRouter);
router.use(adminOperationsRouter);
router.use(maintenanceRouter);

router.use(healthRouter);
router.use(mediaFilesRouter);
router.use(categoriesRouter);
router.use(productsRouter);
router.use(cartRouter);
router.use(ordersRouter);
router.use(quotesRouter);
router.use(adminRouter);
router.use(dashboardRouter);
router.use(offersRouter);
router.use(adminMerchandisingRouter);
router.use(commerceRouter);
router.use(adminCommerceRouter);
router.use(adminRecordsRouter);

export default router;
