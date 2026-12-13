
-- ==========================================
-- CODEBRIDGE ACADEMY DATABASE
-- Initial database setup
-- ==========================================

-- 1. STUDENT PROFILES
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'student'
        CHECK (role IN ('student', 'admin')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Automatically create a profile when a user registers.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name)
    VALUES (
        NEW.id,
        NEW.raw_user_meta_data ->> 'full_name'
    );

    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();


-- 2. FOUR LEARNING PHASES
CREATE TABLE public.phases (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    phase_number INTEGER UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 3. COURSES
CREATE TABLE public.courses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    phase_id BIGINT NOT NULL
        REFERENCES public.phases(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    thumbnail_url TEXT,
    position INTEGER DEFAULT 1,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 4. COURSE MODULES
CREATE TABLE public.modules (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    course_id BIGINT NOT NULL
        REFERENCES public.courses(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    position INTEGER DEFAULT 1,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 5. VIDEO LESSONS
CREATE TABLE public.lessons (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    module_id BIGINT NOT NULL
        REFERENCES public.modules(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    video_url TEXT,
    duration_seconds INTEGER DEFAULT 0,
    position INTEGER DEFAULT 1,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 6. STUDENT ENROLLMENTS
CREATE TABLE public.enrollments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id BIGINT NOT NULL
        REFERENCES public.courses(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(student_id, course_id)
);


-- 7. LESSON LEARNING PROGRESS
CREATE TABLE public.lesson_progress (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    lesson_id BIGINT NOT NULL
        REFERENCES public.lessons(id) ON DELETE CASCADE,
    is_completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    UNIQUE(student_id, lesson_id)
);


-- ==========================================
-- DATABASE SECURITY: ROW LEVEL SECURITY
-- ==========================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;


-- STUDENTS CAN READ THEIR OWN PROFILE
CREATE POLICY "Students read own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);


-- STUDENTS CAN READ PUBLISHED PHASES
CREATE POLICY "Read published phases"
ON public.phases
FOR SELECT
TO anon, authenticated
USING (is_published = TRUE);


-- STUDENTS CAN READ PUBLISHED COURSES
CREATE POLICY "Read published courses"
ON public.courses
FOR SELECT
TO anon, authenticated
USING (
    is_published = TRUE
    AND EXISTS (
        SELECT 1
        FROM public.phases
        WHERE phases.id = courses.phase_id
        AND phases.is_published = TRUE
    )
);


-- STUDENTS CAN READ PUBLISHED MODULES
CREATE POLICY "Read published modules"
ON public.modules
FOR SELECT
TO anon, authenticated
USING (
    is_published = TRUE
    AND EXISTS (
        SELECT 1
        FROM public.courses
        JOIN public.phases
        ON phases.id = courses.phase_id
        WHERE courses.id = modules.course_id
        AND courses.is_published = TRUE
        AND phases.is_published = TRUE
    )
);


-- STUDENTS CAN READ PUBLISHED LESSONS
CREATE POLICY "Read published lessons"
ON public.lessons
FOR SELECT
TO anon, authenticated
USING (
    is_published = TRUE
    AND EXISTS (
        SELECT 1
        FROM public.modules
        JOIN public.courses
        ON courses.id = modules.course_id
        JOIN public.phases
        ON phases.id = courses.phase_id
        WHERE modules.id = lessons.module_id
        AND modules.is_published = TRUE
        AND courses.is_published = TRUE
        AND phases.is_published = TRUE
    )
);


-- STUDENTS CAN READ THEIR OWN ENROLLMENTS
CREATE POLICY "Read own enrollments"
ON public.enrollments
FOR SELECT
TO authenticated
USING (auth.uid() = student_id);


-- STUDENTS CAN ENROLL THEMSELVES
CREATE POLICY "Create own enrollment"
ON public.enrollments
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = student_id);


-- STUDENTS CAN READ THEIR OWN PROGRESS
CREATE POLICY "Read own progress"
ON public.lesson_progress
FOR SELECT
TO authenticated
USING (auth.uid() = student_id);


-- STUDENTS CAN CREATE THEIR OWN PROGRESS
CREATE POLICY "Create own progress"
ON public.lesson_progress
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = student_id);


-- STUDENTS CAN UPDATE THEIR OWN PROGRESS
CREATE POLICY "Update own progress"
ON public.lesson_progress
FOR UPDATE
TO authenticated
USING (auth.uid() = student_id)
WITH CHECK (auth.uid() = student_id);


-- ==========================================
-- INSERT THE FOUR LEARNING PHASES
-- ==========================================

INSERT INTO public.phases
    (phase_number, title, description, is_published)
VALUES
    (
        1,
        'Web Fundamentals',
        'Internet, HTML, CSS, responsive design and CSS frameworks.',
        TRUE
    ),
    (
        2,
        'JavaScript and Algorithms',
        'JavaScript programming, data structures and algorithms.',
        TRUE
    ),
    (
        3,
        'Full-Stack Technologies',
        'Git, GitHub, React, Node.js, Express and databases.',
        TRUE
    ),
    (
        4,
        'Real-World Projects',
        'Build, test and deploy complete full-stack applications.',
        TRUE
    );


-- ==========================================
-- DATABASE SETUP COMPLETE
-- ==========================================
