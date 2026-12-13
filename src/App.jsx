
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";
import Admin from "./admin/Admin";

function App() {
  if (window.location.pathname === "/admin") {
    return <Admin />;
  }

  return <StudentPlatform />;
}

function StudentPlatform() {
  const [phases, setPhases] = useState([]);
  const [courses, setCourses] = useState([]);
  const [modules, setModules] = useState([]);
  const [lessons, setLessons] = useState([]);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [enrollments, setEnrollments] = useState([]);
  const [progress, setProgress] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [page, setPage] = useState("home");
  const [authMode, setAuthMode] = useState("login");
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Load published learning content.
  async function loadLearningContent() {
    setLoading(true);
    setError("");

    const [
      phasesResult,
      coursesResult,
      modulesResult,
      lessonsResult,
    ] = await Promise.all([
      supabase
        .from("phases")
        .select("id, phase_number, title, description")
        .eq("is_published", true)
        .order("phase_number"),

      supabase
        .from("courses")
        .select("id, phase_id, title, description, thumbnail_url, position")
        .eq("is_published", true)
        .order("position"),

      supabase
        .from("modules")
        .select("id, course_id, title, description, position")
        .eq("is_published", true)
        .order("position"),

      supabase
        .from("lessons")
        .select("id, module_id, title, description, video_url, duration_seconds, position")
        .eq("is_published", true)
        .order("position"),
    ]);

    const firstError =
      phasesResult.error ||
      coursesResult.error ||
      modulesResult.error ||
      lessonsResult.error;

    if (firstError) {
      setError(firstError.message);
    } else {
      setPhases(phasesResult.data || []);
      setCourses(coursesResult.data || []);
      setModules(modulesResult.data || []);
      setLessons(lessonsResult.data || []);
    }

    setLoading(false);
  }

  // Load the signed-in student's profile, enrollments and progress.
  async function loadStudentData(currentUser) {
    if (!currentUser) {
      setUser(null);
      setProfile(null);
      setEnrollments([]);
      setProgress([]);
      return;
    }

    setUser(currentUser);

    let { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (profileError) {
      setError(profileError.message);
      return;
    }

    if (!profileData) {
      const name =
        currentUser.user_metadata?.full_name ||
        currentUser.email?.split("@")[0] ||
        "Student";

      const { error: insertError } = await supabase
        .from("profiles")
        .insert({
          id: currentUser.id,
          full_name: name,
          role: "student",
        });

      if (insertError) {
        setError(
          "Your account is signed in, but the student profile could not be created: " +
            insertError.message
        );
        return;
      }

      profileData = {
        id: currentUser.id,
        full_name: name,
        role: "student",
      };
    }

    setProfile(profileData);

    const [enrollmentResult, progressResult] = await Promise.all([
      supabase
        .from("enrollments")
        .select("id, student_id, course_id, enrolled_at")
        .eq("student_id", currentUser.id),

      supabase
        .from("lesson_progress")
        .select("id, student_id, lesson_id, is_completed, completed_at")
        .eq("student_id", currentUser.id),
    ]);

    if (enrollmentResult.error) {
      setError(enrollmentResult.error.message);
    } else {
      setEnrollments(enrollmentResult.data || []);
    }

    if (progressResult.error) {
      setError(progressResult.error.message);
    } else {
      setProgress(progressResult.data || []);
    }
  }

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      await loadLearningContent();

      const { data } = await supabase.auth.getSession();

      if (mounted) {
        await loadStudentData(data.session?.user || null);
      }
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        loadStudentData(session?.user || null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Student registration and login.
  async function handleAuth(event) {
    event.preventDefault();
    setAuthLoading(true);
    setError("");
    setMessage("");

    try {
      if (authMode === "signup") {
        const { data, error: signUpError } =
          await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                full_name: fullName,
              },
            },
          });

        if (signUpError) throw signUpError;

        if (data.session) {
          await loadStudentData(data.user);
          setPage("dashboard");
          setMessage("Your student account has been created.");
        } else {
          setMessage(
            "Registration successful. Please check your email to confirm your account, then log in."
          );
        }
      } else {
        const { data, error: loginError } =
          await supabase.auth.signInWithPassword({
            email,
            password,
          });

        if (loginError) throw loginError;

        await loadStudentData(data.user);
        setPage("dashboard");
        setMessage("Welcome back!");
      }

      setPassword("");
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    const { error: logoutError } = await supabase.auth.signOut();

    if (logoutError) {
      setError(logoutError.message);
      return;
    }

    setUser(null);
    setProfile(null);
    setEnrollments([]);
    setProgress([]);
    setSelectedCourse(null);
    setSelectedLesson(null);
    setPage("home");
    setMessage("You have logged out.");
  }

  // Enroll the current student in a course.
  async function enrollInCourse(course) {
    if (!user) {
      setSelectedCourse(course);
      setAuthMode("login");
      setPage("auth");
      setMessage("Please log in to enroll in this course.");
      return;
    }

    const alreadyEnrolled = enrollments.some(
      (item) => item.course_id === course.id
    );

    if (alreadyEnrolled) {
      setSelectedCourse(course);
      setPage("course");
      return;
    }

    setError("");
    setMessage("");

    const { data, error: enrollmentError } = await supabase
      .from("enrollments")
      .insert({
        student_id: user.id,
        course_id: course.id,
      })
      .select()
      .single();

    if (enrollmentError) {
      setError(enrollmentError.message);
      return;
    }

    setEnrollments((previous) => [...previous, data]);
    setSelectedCourse(course);
    setPage("course");
    setMessage("You have successfully enrolled in this course.");
  }

  function isEnrolled(courseId) {
    return enrollments.some(
      (item) => item.course_id === courseId
    );
  }

  function isLessonCompleted(lessonId) {
    return progress.some(
      (item) =>
        item.lesson_id === lessonId && item.is_completed
    );
  }

  function getCourseLessons(courseId) {
    const courseModules = modules.filter(
      (module) => module.course_id === courseId
    );

    return courseModules.flatMap((module) =>
      lessons.filter((lesson) => lesson.module_id === module.id)
    );
  }

  function getCourseProgress(courseId) {
    const courseLessons = getCourseLessons(courseId);

    if (courseLessons.length === 0) return 0;

    const completed = courseLessons.filter((lesson) =>
      isLessonCompleted(lesson.id)
    ).length;

    return Math.round((completed / courseLessons.length) * 100);
  }

  // Mark a lesson complete or incomplete.
  async function toggleLessonCompletion(lesson) {
    if (!user) return;

    const existing = progress.find(
      (item) => item.lesson_id === lesson.id
    );

    if (existing?.is_completed) {
      const { error: updateError } = await supabase
        .from("lesson_progress")
        .update({
          is_completed: false,
          completed_at: null,
        })
        .eq("id", existing.id)
        .eq("student_id", user.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setProgress((previous) =>
        previous.map((item) =>
          item.id === existing.id
            ? {
                ...item,
                is_completed: false,
                completed_at: null,
              }
            : item
        )
      );
    } else if (existing) {
      const completedAt = new Date().toISOString();

      const { error: updateError } = await supabase
        .from("lesson_progress")
        .update({
          is_completed: true,
          completed_at: completedAt,
        })
        .eq("id", existing.id)
        .eq("student_id", user.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setProgress((previous) =>
        previous.map((item) =>
          item.id === existing.id
            ? {
                ...item,
                is_completed: true,
                completed_at: completedAt,
              }
            : item
        )
      );
    } else {
      const completedAt = new Date().toISOString();

      const { data, error: insertError } = await supabase
        .from("lesson_progress")
        .insert({
          student_id: user.id,
          lesson_id: lesson.id,
          is_completed: true,
          completed_at: completedAt,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setProgress((previous) => [...previous, data]);
    }
  }

  function openLesson(lesson) {
    setSelectedLesson(lesson);
    setPage("lesson");
  }

  function openCourse(course) {
    setSelectedCourse(course);
    setPage("course");
    setSelectedLesson(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getVideoEmbedUrl(url) {
    if (!url) return "";

    try {
      const parsed = new URL(url);

      if (
        parsed.hostname.includes("youtube.com") ||
        parsed.hostname.includes("www.youtube.com")
      ) {
        const videoId = parsed.searchParams.get("v");
        return videoId
          ? `https://www.youtube.com/embed/${videoId}`
          : "";
      }

      if (parsed.hostname === "youtu.be") {
        const videoId = parsed.pathname.slice(1);
        return videoId
          ? `https://www.youtube.com/embed/${videoId}`
          : "";
      }

      if (parsed.hostname.includes("vimeo.com")) {
        const videoId = parsed.pathname.split("/").filter(Boolean).pop();
        return videoId
          ? `https://player.vimeo.com/video/${videoId}`
          : "";
      }

      return "";
    } catch {
      return "";
    }
  }

  const totalCompleted = progress.filter(
    (item) => item.is_completed
  ).length;

  const enrolledCourses = courses.filter((course) =>
    isEnrolled(course.id)
  );

  return (
    <div className="app">
      <header className="navbar">
        <a
          href="#home"
          className="logo"
          onClick={() => setPage("home")}
        >
          CODEBRIDGE<span> ACADEMY</span>
        </a>

        <nav className="nav-links">
          <button onClick={() => setPage("home")}>Home</button>
          <button onClick={() => setPage("home")}>Courses</button>
          {user && (
            <button onClick={() => setPage("dashboard")}>
              My Learning
            </button>
          )}
          <a href="#about" onClick={() => setPage("home")}>
            About
          </a>
        </nav>

        <div className="nav-buttons">
          {user ? (
            <>
              <button
                className="login-btn"
                onClick={() => setPage("dashboard")}
              >
                My Dashboard
              </button>
              <button className="signup-btn" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <button
                className="login-btn"
                onClick={() => {
                  setAuthMode("login");
                  setPage("auth");
                }}
              >
                Login
              </button>
              <button
                className="signup-btn"
                onClick={() => {
                  setAuthMode("signup");
                  setPage("auth");
                }}
              >
                Register
              </button>
            </>
          )}
        </div>
      </header>

      <main>
        {error && (
          <div className="notice error-notice">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}

        {message && (
          <div className="notice success-notice">
            {message}
            <button onClick={() => setMessage("")}>×</button>
          </div>
        )}

        {/* HOME PAGE */}
        {page === "home" && (
          <>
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
                  <button
                    className="primary-btn"
                    onClick={() =>
                      document
                        .getElementById("courses")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    Explore Courses →
                  </button>

                  <a href="#about" className="secondary-btn">
                    Discover More
                  </a>
                </div>

                <div className="hero-info">
                  <div>
                    <strong>{phases.length}</strong>
                    <span>Learning Phases</span>
                  </div>
                  <div>
                    <strong>{courses.length}</strong>
                    <span>Published Courses</span>
                  </div>
                  <div>
                    <strong>{lessons.length}</strong>
                    <span>Video Lessons</span>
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
                  Follow structured phases and courses designed to
                  take you from beginner to full-stack development.
                </p>
              </div>

              {loading && (
                <p className="loading-text">
                  Loading courses from Supabase...
                </p>
              )}

              {!loading && phases.length === 0 && !error && (
                <p className="loading-text">
                  No published phases found yet.
                </p>
              )}

              <div className="phase-grid">
                {phases.map((phase) => {
                  const phaseCourses = courses.filter(
                    (course) => course.phase_id === phase.id
                  );

                  return (
                    <article className="phase-card" key={phase.id}>
                      <div className="phase-number">
                        PHASE{" "}
                        {String(phase.phase_number).padStart(2, "0")}
                      </div>

                      <h3>{phase.title}</h3>
                      <p>{phase.description}</p>

                      <div className="phase-course-list">
                        {phaseCourses.length === 0 ? (
                          <span>No published courses yet.</span>
                        ) : (
                          phaseCourses.map((course) => (
                            <button
                              key={course.id}
                              className="phase-course-item"
                              onClick={() => openCourse(course)}
                            >
                              {course.title}
                              <span>Explore →</span>
                            </button>
                          ))
                        )}
                      </div>
                    </article>
                  );
                })}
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
              <button
                className="primary-btn"
                onClick={() => {
                  setAuthMode("signup");
                  setPage("auth");
                }}
              >
                Create Student Account →
              </button>
            </section>
          </>
        )}

        {/* LOGIN AND REGISTRATION */}
        {page === "auth" && (
          <section className="auth-section">
            <div className="auth-card">
              <div className="auth-heading">
                <span>CODEBRIDGE ACADEMY</span>
                <h2>
                  {authMode === "login"
                    ? "Student Login"
                    : "Create Your Account"}
                </h2>
                <p>
                  {authMode === "login"
                    ? "Log in to continue your learning journey."
                    : "Register to access courses and track your progress."}
                </p>
              </div>

              <form onSubmit={handleAuth}>
                {authMode === "signup" && (
                  <label>
                    Full Name
                    <input
                      type="text"
                      value={fullName}
                      onChange={(event) =>
                        setFullName(event.target.value)
                      }
                      placeholder="Enter your full name"
                      required
                    />
                  </label>
                )}

                <label>
                  Email Address
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Enter your email"
                    required
                  />
                </label>

                <label>
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    minLength="6"
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="primary-btn auth-submit"
                  disabled={authLoading}
                >
                  {authLoading
                    ? "Please wait..."
                    : authMode === "login"
                    ? "Login"
                    : "Create Account"}
                </button>
              </form>

              <p className="auth-switch">
                {authMode === "login"
                  ? "Don't have an account?"
                  : "Already have an account?"}{" "}
                <button
                  onClick={() => {
                    setAuthMode(
                      authMode === "login" ? "signup" : "login"
                    );
                    setError("");
                    setMessage("");
                  }}
                >
                  {authMode === "login" ? "Register" : "Login"}
                </button>
              </p>

              <button
                className="back-link"
                onClick={() => setPage("home")}
              >
                ← Back to homepage
              </button>
            </div>
          </section>
        )}

        {/* STUDENT DASHBOARD */}
        {page === "dashboard" && (
          <section className="student-section">
            {!user ? (
              <div className="empty-state">
                <h2>Please log in first</h2>
                <button
                  className="primary-btn"
                  onClick={() => setPage("auth")}
                >
                  Login
                </button>
              </div>
            ) : (
              <>
                <div className="student-welcome">
                  <div>
                    <span>STUDENT DASHBOARD</span>
                    <h1>
                      Welcome, {profile?.full_name || "Student"}!
                    </h1>
                    <p>Continue learning and track your progress.</p>
                  </div>
                  <button
                    className="primary-btn"
                    onClick={() => setPage("home")}
                  >
                    Explore Courses
                  </button>
                </div>

                <div className="student-stats">
                  <div>
                    <strong>{enrollments.length}</strong>
                    <span>Enrolled Courses</span>
                  </div>
                  <div>
                    <strong>{totalCompleted}</strong>
                    <span>Completed Lessons</span>
                  </div>
                  <div>
                    <strong>{courses.length}</strong>
                    <span>Available Courses</span>
                  </div>
                </div>

                <div className="student-content">
                  <div className="student-section-heading">
                    <h2>My Courses</h2>
                    <p>Courses you have enrolled in.</p>
                  </div>

                  {enrolledCourses.length === 0 ? (
                    <div className="empty-state">
                      <h3>You have not enrolled in a course yet.</h3>
                      <p>Explore our published courses to get started.</p>
                      <button
                        className="primary-btn"
                        onClick={() => setPage("home")}
                      >
                        Browse Courses
                      </button>
                    </div>
                  ) : (
                    <div className="student-course-grid">
                      {enrolledCourses.map((course) => (
                        <article
                          className="student-course-card"
                          key={course.id}
                        >
                          {course.thumbnail_url && (
                            <img
                              src={course.thumbnail_url}
                              alt={course.title}
                            />
                          )}

                          <div className="student-course-body">
                            <h3>{course.title}</h3>
                            <p>{course.description}</p>

                            <div className="progress-label">
                              <span>Course Progress</span>
                              <strong>
                                {getCourseProgress(course.id)}%
                              </strong>
                            </div>

                            <div className="progress-track">
                              <div
                                className="progress-fill"
                                style={{
                                  width: `${getCourseProgress(
                                    course.id
                                  )}%`,
                                }}
                              ></div>
                            </div>

                            <button
                              className="primary-btn course-action"
                              onClick={() => openCourse(course)}
                            >
                              Continue Learning →
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* COURSE DETAILS */}
        {page === "course" && selectedCourse && (
          <section className="learning-section">
            <button
              className="back-link"
              onClick={() =>
                setPage(user ? "dashboard" : "home")
              }
            >
              ← Back
            </button>

            <div className="learning-heading">
              <span>COURSE DETAILS</span>
              <h1>{selectedCourse.title}</h1>
              <p>{selectedCourse.description}</p>

              {user && isEnrolled(selectedCourse.id) ? (
                <div className="course-progress-summary">
                  <strong>
                    {getCourseProgress(selectedCourse.id)}% completed
                  </strong>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${getCourseProgress(
                          selectedCourse.id
                        )}%`,
                      }}
                    ></div>
                  </div>
                </div>
              ) : (
                <button
                  className="primary-btn"
                  onClick={() => enrollInCourse(selectedCourse)}
                >
                  Enroll in This Course
                </button>
              )}
            </div>

            <div className="module-list">
              {modules
                .filter(
                  (module) => module.course_id === selectedCourse.id
                )
                .map((module, index) => {
                  const moduleLessons = lessons.filter(
                    (lesson) => lesson.module_id === module.id
                  );

                  return (
                    <article className="module-card" key={module.id}>
                      <div className="module-heading">
                        <span>MODULE {index + 1}</span>
                        <h2>{module.title}</h2>
                        <p>{module.description}</p>
                      </div>

                      <div className="lesson-list">
                        {moduleLessons.length === 0 ? (
                          <p>No published lessons in this module.</p>
                        ) : (
                          moduleLessons.map((lesson, lessonIndex) => {
                            const completed = isLessonCompleted(
                              lesson.id
                            );

                            return (
                              <div
                                className="lesson-row"
                                key={lesson.id}
                              >
                                <div className="lesson-number">
                                  {completed ? "✓" : lessonIndex + 1}
                                </div>

                                <div className="lesson-information">
                                  <h3>{lesson.title}</h3>
                                  <p>
                                    {lesson.duration_seconds
                                      ? `${Math.ceil(
                                          lesson.duration_seconds / 60
                                        )} minutes`
                                      : "Video lesson"}
                                  </p>
                                </div>

                                {user && isEnrolled(selectedCourse.id) ? (
                                  <button
                                    className="lesson-open-btn"
                                    onClick={() => openLesson(lesson)}
                                  >
                                    {completed ? "Review" : "Start Lesson"} →
                                  </button>
                                ) : (
                                  <span className="lesson-locked">
                                    Enroll to access
                                  </span>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </article>
                  );
                })}

              {modules.filter(
                (module) => module.course_id === selectedCourse.id
              ).length === 0 && (
                <div className="empty-state">
                  No published modules are available for this course.
                </div>
              )}
            </div>
          </section>
        )}

        {/* VIDEO LESSON */}
        {page === "lesson" && selectedLesson && selectedCourse && (
          <section className="learning-section">
            <button
              className="back-link"
              onClick={() => setPage("course")}
            >
              ← Back to {selectedCourse.title}
            </button>

            <div className="lesson-page">
              <div className="lesson-page-heading">
                <span>VIDEO LESSON</span>
                <h1>{selectedLesson.title}</h1>
                <p>{selectedLesson.description}</p>
              </div>

              <div className="video-container">
                {getVideoEmbedUrl(selectedLesson.video_url) ? (
                  <iframe
                    src={getVideoEmbedUrl(selectedLesson.video_url)}
                    title={selectedLesson.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  ></iframe>
                ) : selectedLesson.video_url ? (
                  <div className="video-unavailable">
                    <p>
                      This video URL cannot be embedded automatically.
                    </p>
                    <a
                      href={selectedLesson.video_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open video in a new tab →
                    </a>
                  </div>
                ) : (
                  <div className="video-unavailable">
                    No video has been added to this lesson yet.
                  </div>
                )}
              </div>

              <div className="lesson-description">
                <h2>About This Lesson</h2>
                <p>
                  {selectedLesson.description ||
                    "Continue learning and complete this lesson when you are ready."}
                </p>

                <button
                  className={
                    isLessonCompleted(selectedLesson.id)
                      ? "completed-btn"
                      : "primary-btn"
                  }
                  onClick={() =>
                    toggleLessonCompletion(selectedLesson)
                  }
                >
                  {isLessonCompleted(selectedLesson.id)
                    ? "✓ Lesson Completed — Mark Incomplete"
                    : "Mark Lesson as Complete"}
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <a
          href="#home"
          className="logo"
          onClick={() => setPage("home")}
        >
          CODEBRIDGE<span> ACADEMY</span>
        </a>
        <p>© 2026 CODEBRIDGE ACADEMY. Learn. Code. Build.</p>
      </footer>
    </div>
  );
}

export default App;
