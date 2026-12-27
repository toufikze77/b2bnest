import { Link, useNavigate } from "react-router-dom";
import ShareButton from "./ShareButton";
import { useAccess } from "@/hooks/useAccess";
import { OPERATOR, OPERATOR_NAME_AND_NUMBER } from "@/lib/operator";

const Footer = () => {
  const navigate = useNavigate();
  // The Marketing Materials page is public; only its footer link is for platform owners (owner role or a master account,
  // decided by the server in my_access_state()). Phase 12b replaced the two hard-coded emails with this.
  const access = useAccess();
  const canSeeMarketing = !access.loading && access.state === 'owner';

  return (
    <footer className="bg-gray-900 text-white py-12 px-4 sm:px-6 lg:px-8">
      {/* Same 1200px content width as the homepage sections, so every left edge lines up on wide screens. */}
      <div className="max-w-[1200px] mx-auto" data-testid="footer-inner">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <div className="mb-4">
              <span className="text-xl font-bold">B2BNEST</span>
            </div>
            <p className="text-gray-400">
              AI-powered business tools and automation for modern companies.
            </p>
          </div>
          <div>
            <h2 className="text-base font-semibold mb-4">Pages</h2>
            <ul className="space-y-2 text-gray-400">
              <li>
                <button 
                  onClick={() => navigate('/business-tools')}
                  className="hover:text-white transition-colors"
                >
                  Business Tools
                </button>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/ai-studio')}
                  className="hover:text-white transition-colors"
                >
                  AI Studio
                </button>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/pricing')}
                  className="hover:text-white transition-colors"
                >
                  Pricing
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-base font-semibold mb-4">Support</h2>
            <ul className="space-y-2 text-gray-400">
              <li>
                <button 
                  onClick={() => navigate('/help')}
                  className="hover:text-white transition-colors"
                >
                  Help Center
                </button>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/contact')}
                  className="hover:text-white transition-colors"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/knowledge-base')}
                  className="hover:text-white transition-colors"
                >
                  Knowledge Base
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-base font-semibold mb-4">Company</h2>
            <ul className="space-y-2 text-gray-400">
              <li>
                <button 
                  onClick={() => navigate('/about')}
                  className="hover:text-white transition-colors"
                >
                  About Us
                </button>
              </li>
              <li>
                {/* Real links (not buttons), so Google's verification check and crawlers can follow them. */}
                <Link to="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-white transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/business-resources')}
                  className="hover:text-white transition-colors"
                >
                  Business Resources
                </button>
              </li>
              <li>
                <button 
                  onClick={() => navigate('/blog')}
                  className="hover:text-white transition-colors"
                >
                  Blog
                </button>
              </li>
              {canSeeMarketing && (
                <li>
                  <button 
                    onClick={() => navigate('/marketing-materials')}
                    className="hover:text-white transition-colors"
                  >
                    Marketing Materials
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-800 mt-8 pt-8">
          <div className="flex flex-col items-center gap-4 mb-6">
            <div className="flex items-center gap-2">
              <span className="text-gray-400 text-sm">Share B2BNEST:</span>
              <ShareButton variant="outline" size="sm" />
            </div>
            <ul aria-label="B2BNEST on social media" className="flex items-center gap-6 text-sm text-gray-400">
              <li>
                <a href="https://www.linkedin.com/company/b2bnest" target="_blank" rel="noopener noreferrer"
                  className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                  LinkedIn
                </a>
              </li>
              <li>
                <a href="https://twitter.com/B2BNEST" target="_blank" rel="noopener noreferrer"
                  className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                  X @B2BNEST
                </a>
              </li>
            </ul>
          </div>
          <div className="text-center text-gray-400">
            <p>&copy; {new Date().getFullYear()} {OPERATOR_NAME_AND_NUMBER}. All rights reserved.</p>
            <p className="text-sm mt-2">Registered in {OPERATOR.jurisdiction}. Registered office: {OPERATOR.registeredOffice}</p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
