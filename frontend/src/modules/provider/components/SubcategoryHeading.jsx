/** The name of a subcategory and how many services are under it. */
const SubcategoryHeading = ({ group, className = "" }) =>
  group.name ? (
    <h3 data-subcategory className={`flex items-baseline gap-2 text-left text-[14.5px] font-semibold text-slate-900 dark:text-white ${className}`}>
      <span className="min-w-0 truncate">{group.name}</span>
      <span className="shrink-0 text-[12.5px] font-normal text-slate-500 dark:text-slate-400">{group.items.length}</span>
    </h3>
  ) : null;

export default SubcategoryHeading;
