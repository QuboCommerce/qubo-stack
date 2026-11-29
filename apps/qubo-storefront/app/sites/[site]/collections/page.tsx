import { pageParam, templateRoute } from "@/lib/template-page";

const route = templateRoute("collection_list", { view: (search) => ({ collection: "all", page: pageParam(search) }) });
export const generateMetadata = route.generateMetadata;
export default route.Page;
