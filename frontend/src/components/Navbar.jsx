import { LogoIcon } from "./Icons";

export default function Navbar() {
  return (
    <nav className="ds-nav">
      <div className="ds-nav-logo">
        <div className="ds-nav-icon">
          <LogoIcon />
        </div>
        <span className="ds-nav-title">cleandoc</span>
      </div>
    </nav>
  );
}