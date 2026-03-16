// Navbar.jsx
import { LogoIcon } from "../components/Icons"; // oder wo deine Icons liegen

export default function Navbar() {
  return (
    <nav className="ds-nav">
      <div className="ds-nav-logo">
        <div className="ds-nav-icon">
          <LogoIcon /> {/* <-- hier kommt das SVG Logo rein */}
        </div>
        <span className="ds-nav-title">DocScan</span>
      </div>
    </nav>
  );
}