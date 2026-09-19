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

const router: IRouter = Router();

router.use(healthRouter);
router.use(categoriesRouter);
router.use(productsRouter);
router.use(cartRouter);
router.use(ordersRouter);
router.use(quotesRouter);
router.use(adminRouter);
router.use(dashboardRouter);
router.use(offersRouter);
router.use(adminMerchandisingRouter);

export default router;
