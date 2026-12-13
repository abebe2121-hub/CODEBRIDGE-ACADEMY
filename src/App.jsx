
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";
import Admin from "./admin/Admin";

function App() {
    if (window.location.pathname === "/admin") {
    return <Admin />;
  }
  const [phases, setPhases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchPhases() {
      const { data, error } = await supabase
        .from("phases")
        .select("id, phase_number, title, description")
        .eq("is_published", true)
        .order("phase_number", { ascending: true });

      if (error) {
        setError(error.message);
      } else {
        setPhases(data || []);
      }

      setLoading(false);
    }

    fetchPhases();
  }, []);

  return (
    <div className="app">
      <header className="navbar">
        <a href="#home" className="logo">
          CODEBRIDGE<span> ACADEMY</span>
        </a>

        <nav className="nav-links">
          <a href="#home">Home</a>
          <a href="#courses">Courses</a>
          <a href="#about">About</a>
          <a href="#contact">Contact</a>
        </nav>

        <div className="nav-buttons">
          <a href="#login" className="login-btn">Login</a>
          <a href="#courses" className="signup-btn">Get Started</a>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <span className="hero-label">
              YOUR JOURNEY TO FULL-STACK DEVELOPMENT
            </span>

            <h1>
              Learn to Code.
              <br />
              Build Your <span>Future.</span>
            </h1>

            <p>
              Master web development through structured video
              courses, practical exercises, and real-world projects.
              Start as a beginner and become a Full-Stack Developer.
            </p>

            <div className="hero-buttons">
              <a href="#courses" className="primary-btn">
                Explore Courses →
              </a>
              <a href="#about" className="secondary-btn">
                Discover More
              </a>
            </div>

            <div className="hero-info">
              <div>
                <strong>4</strong>
                <span>Learning Phases</span>
              </div>
              <div>
                <strong>100%</strong>
                <span>Practical Learning</span>
              </div>
              <div>
                <strong>1</strong>
                <span>Learning Journey</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="code-card">
              <div className="code-header">
                <span></span><span></span><span></span>
                <small>developer.js</small>
              </div>
              <pre>{`const developer = {
  skills: ["HTML", "CSS", "JavaScript",
    "React", "Node.js"],
  goal: "Build the Future"
};

console.log(developer);`}</pre>
              <div className="code-footer">
                <span>● Learning in progress</span>
                <span>100% Potential</span>
              </div>
            </div>
          </div>
        </section>

        <section className="courses section" id="courses">
          <div className="section-heading">
            <span>OUR LEARNING PATH</span>
            <h2>Become a Full-Stack Developer</h2>
            <p>
              Four structured phases designed to take you from
              beginner to full-stack project development.
            </p>
          </div>

          {loading && <p>Loading courses from Supabase...</p>}

          {error && (
            <p className="error-message">
              Could not load phases: {error}
            </p>
          )}

          {!loading && !error && phases.length === 0 && (
            <p>No published phases found.</p>
          )}

          <div className="phase-grid">
            {phases.map((phase) => (
              <article className="phase-card" key={phase.id}>
                <div className="phase-number">
                  PHASE {String(phase.phase_number).padStart(2, "0")}
                </div>

                <h3>{phase.title}</h3>
                <p>{phase.description}</p>

                <a href="#contact" className="phase-link">
                  Explore Phase →
                </a>
              </article>
            ))}
          </div>
        </section>

        <section className="about section" id="about">
          <div className="section-heading">
            <span>WHY CODEBRIDGE ACADEMY?</span>
            <h2>Learn Skills That Build Your Future</h2>
          </div>

          <div className="benefits">
            <div>
              <h3>Video Learning</h3>
              <p>Follow organized lessons at your own pace.</p>
            </div>
            <div>
              <h3>Practical Exercises</h3>
              <p>Practice programming concepts through exercises.</p>
            </div>
            <div>
              <h3>Real Projects</h3>
              <p>Build applications using modern technologies.</p>
            </div>
          </div>
        </section>

        <section className="cta" id="contact">
          <h2>Your Coding Journey Starts Here.</h2>
          <p>Learn. Code. Build. Become a Full-Stack Developer.</p>
          <a href="#courses" className="primary-btn">
            Start Learning →
          </a>
        </section>
      </main>

      <footer className="footer">
        <a href="#home" className="logo">
          CODEBRIDGE<span> ACADEMY</span>
        </a>
        <p>© 2026 CODEBRIDGE ACADEMY. Learn. Code. Build.</p>
      </footer>
    </div>
  );
}

export default App;
