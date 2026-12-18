import { ArrowUpRight } from "lucide-react";
import { mySocials } from "../constants";
import Icon from "../components/Icon";

const Footer = () => (
  <section className="flex flex-wrap items-center justify-between gap-5 pb-3 text-sm text-neutral-400 c-space">
    <div className="mb-4 bg-gradient-to-r from-transparent via-neutral-700 to-transparent h-[1px] w-full" />
    <div className="flex gap-5">
      {mySocials.map((social) => (
        <a key={social.name} href={social.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-white duration-200">
          {social.name}
          <Icon icon={ArrowUpRight} size={16} />
        </a>
      ))}
    </div>
    <p>© 2026 Jason Nguyen</p>
  </section>
);

export default Footer;
