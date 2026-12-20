import { CircleAlert, CircleCheck } from "lucide-react";
import LiquidGlass from "./LiquidGlass";
import Icon from "./Icon";

const Alert = ({ type, text }) => {
  const failed = type === "danger";
  return (
    <LiquidGlass
      role={failed ? "alert" : "status"}
      className="fixed z-50 inset-x-4 mx-auto w-fit sm:mr-1 bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
      contentClassName="flex items-center gap-3 py-3.5 pl-4 pr-6"
      radius={28}
      tint={0.72}
      tilt={4}
      initial={{ opacity: 0, y: 50, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 50, scale: 0.8 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
    >
      <span className={`flex shrink-0 ${failed ? "text-red-300" : ""}`}><Icon icon={failed ? CircleAlert : CircleCheck} size={24} tone={failed ? "plain" : undefined} /></span>
      <span className="text-sm font-medium text-white text-pretty"><span className="sr-only">{failed ? "Failed: " : "Success: "}</span>{text}</span>
    </LiquidGlass>
  );
};

export default Alert;
