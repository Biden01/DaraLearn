-- Схема library (библиотека DaraUstaz, бывший Ustaz) — снимок на 2026-12-04, alembic-голова библиотеки a7b8c9d0e1f2.
-- Применяется миграцией 0026 только на пустой базе (тесты, CI, новый стенд): на проде таблицы уже созданы
-- alembic'ом библиотеки. Дальше схему меняют только миграции платформы.
CREATE SCHEMA IF NOT EXISTS library;
-- card_topics
CREATE TABLE IF NOT EXISTS library.card_topics (
	id SERIAL NOT NULL, 
	topic VARCHAR(255) NOT NULL, 
	parent_topic_id INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(parent_topic_id) REFERENCES library.card_topics (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_card_topics_topic ON library.card_topics (topic);
CREATE INDEX IF NOT EXISTS ix_card_topics_parent_topic_id ON library.card_topics (parent_topic_id);
CREATE INDEX IF NOT EXISTS ix_card_topics_id ON library.card_topics (id);
-- institution_types
CREATE TABLE IF NOT EXISTS library.institution_types (
	id SERIAL NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	code VARCHAR(50), 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	UNIQUE (name), 
	UNIQUE (code)
);
CREATE INDEX IF NOT EXISTS ix_institution_types_id ON library.institution_types (id);
-- subjects
CREATE TABLE IF NOT EXISTS library.subjects (
	id SERIAL NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	code VARCHAR(50) NOT NULL, 
	platform_slug VARCHAR(50), 
	section VARCHAR(30), 
	is_level BOOLEAN DEFAULT 'false' NOT NULL, 
	is_visible BOOLEAN DEFAULT true NOT NULL, 
	image_url VARCHAR(500), 
	hero_image_url VARCHAR(500), 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_subjects_code ON library.subjects (code);
CREATE INDEX IF NOT EXISTS ix_subjects_id ON library.subjects (id);
-- templates
CREATE TABLE IF NOT EXISTS library.templates (
	id SERIAL NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	code_name VARCHAR(50) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	UNIQUE (code_name)
);
CREATE INDEX IF NOT EXISTS ix_templates_id ON library.templates (id);
-- chat_conversations
CREATE TABLE IF NOT EXISTS library.chat_conversations (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	title VARCHAR(200), 
	subject VARCHAR(50), 
	message_count INTEGER NOT NULL, 
	total_tokens INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
-- password_reset_requests
CREATE TABLE IF NOT EXISTS library.password_reset_requests (
	id SERIAL NOT NULL, 
	token VARCHAR(64) NOT NULL, 
	user_id INTEGER NOT NULL, 
	iin VARCHAR(12) NOT NULL, 
	document_path VARCHAR(500) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	approve_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	approved_at TIMESTAMP WITH TIME ZONE, 
	used_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_password_reset_requests_token ON library.password_reset_requests (token);
CREATE INDEX IF NOT EXISTS ix_password_reset_requests_user_id ON library.password_reset_requests (user_id);
-- payments
CREATE TABLE IF NOT EXISTS library.payments (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	months INTEGER NOT NULL, 
	amount INTEGER NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	provider VARCHAR(32) NOT NULL, 
	reference VARCHAR(16) NOT NULL, 
	external_id VARCHAR(128), 
	note TEXT, 
	confirmed_by_id INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	claimed_at TIMESTAMP WITH TIME ZONE, 
	paid_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 
	FOREIGN KEY(confirmed_by_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_payments_user_id ON library.payments (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_reference ON library.payments (reference);
CREATE INDEX IF NOT EXISTS ix_payments_external_id ON library.payments (external_id);
CREATE INDEX IF NOT EXISTS ix_payments_status ON library.payments (status);
-- platform_subscriptions
CREATE TABLE IF NOT EXISTS library.platform_subscriptions (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	end_date DATE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_platform_subscriptions_user_id ON library.platform_subscriptions (user_id);
-- presentation_templates
CREATE TABLE IF NOT EXISTS library.presentation_templates (
	id SERIAL NOT NULL, 
	name VARCHAR(150) NOT NULL, 
	subject VARCHAR(100), 
	description TEXT, 
	file_path VARCHAR(500) NOT NULL, 
	original_filename VARCHAR(300), 
	preview_path VARCHAR(500), 
	layout_count INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	sort_order INTEGER NOT NULL, 
	created_by_id INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(created_by_id) REFERENCES public.users (id) ON DELETE SET NULL
);
-- presentations
CREATE TABLE IF NOT EXISTS library.presentations (
	id SERIAL NOT NULL, 
	owner_id INTEGER NOT NULL, 
	title VARCHAR(300) NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	original_filename VARCHAR(300), 
	slide_count INTEGER NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	slide_image_paths JSON NOT NULL, 
	error_message TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(owner_id) REFERENCES public.users (id) ON DELETE CASCADE
);
-- qmj
CREATE TABLE IF NOT EXISTS library.qmj (
	id SERIAL NOT NULL, 
	grade INTEGER, 
	quarter INTEGER, 
	code VARCHAR(50), 
	title TEXT NOT NULL, 
	text TEXT, 
	hour INTEGER, 
	"order" INTEGER, 
	file VARCHAR(500), 
	author_id INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(author_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_qmj_code ON library.qmj (code);
CREATE INDEX IF NOT EXISTS ix_qmj_grade ON library.qmj (grade);
CREATE INDEX IF NOT EXISTS ix_qmj_created_at ON library.qmj (created_at);
CREATE INDEX IF NOT EXISTS ix_qmj_author_id ON library.qmj (author_id);
CREATE INDEX IF NOT EXISTS ix_qmj_id ON library.qmj (id);
CREATE INDEX IF NOT EXISTS ix_qmj_order ON library.qmj ("order");
CREATE INDEX IF NOT EXISTS ix_qmj_quarter ON library.qmj (quarter);
-- subject_institution_type
CREATE TABLE IF NOT EXISTS library.subject_institution_type (
	subject_id INTEGER, 
	institution_type_id INTEGER, 
	FOREIGN KEY(subject_id) REFERENCES library.subjects (id) ON DELETE CASCADE, 
	FOREIGN KEY(institution_type_id) REFERENCES library.institution_types (id) ON DELETE CASCADE
);
-- teaching_materials
CREATE TABLE IF NOT EXISTS library.teaching_materials (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	material_type VARCHAR(20) NOT NULL, 
	title VARCHAR(300) NOT NULL, 
	subject VARCHAR(100) NOT NULL, 
	grade VARCHAR(50) NOT NULL, 
	topic VARCHAR(300) NOT NULL, 
	content JSON NOT NULL, 
	ai_model VARCHAR(50), 
	difficulty_level VARCHAR(20), 
	estimated_time INTEGER, 
	question_count INTEGER, 
	tags JSON, 
	view_count INTEGER NOT NULL, 
	download_count INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
-- tests
CREATE TABLE IF NOT EXISTS library.tests (
	id SERIAL NOT NULL, 
	title VARCHAR(200) NOT NULL, 
	subject VARCHAR(200) NOT NULL, 
	user_id INTEGER, 
	duration INTEGER NOT NULL, 
	difficulty VARCHAR(10) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_tests_created_at ON library.tests (created_at);
CREATE INDEX IF NOT EXISTS ix_tests_user_id ON library.tests (user_id);
CREATE INDEX IF NOT EXISTS ix_tests_title ON library.tests (title);
CREATE INDEX IF NOT EXISTS ix_tests_id ON library.tests (id);
CREATE INDEX IF NOT EXISTS ix_tests_subject ON library.tests (subject);
-- windows
CREATE TABLE IF NOT EXISTS library.windows (
	id SERIAL NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	template_id INTEGER, 
	link VARCHAR(255), 
	nsub BOOLEAN, 
	image_url VARCHAR(500), 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(template_id) REFERENCES library.templates (id)
);
CREATE INDEX IF NOT EXISTS ix_windows_id ON library.windows (id);
-- cards
CREATE TABLE IF NOT EXISTS library.cards (
	id SERIAL NOT NULL, 
	author_id INTEGER, 
	name TEXT NOT NULL, 
	description TEXT, 
	level VARCHAR(12), 
	for_all_subjects BOOLEAN DEFAULT 'false' NOT NULL, 
	grade INTEGER, 
	quarter INTEGER, 
	topic_id INTEGER, 
	window_id INTEGER, 
	subject_card VARCHAR(255), 
	file_path VARCHAR(500), 
	url VARCHAR(500), 
	iframe BOOLEAN, 
	img1_url VARCHAR(500), 
	img2_url VARCHAR(500), 
	img3_url VARCHAR(500), 
	img4_url VARCHAR(500), 
	img5_url VARCHAR(500), 
	video1_url VARCHAR(500), 
	video1_file_path VARCHAR(500), 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(author_id) REFERENCES public.users (id), 
	FOREIGN KEY(topic_id) REFERENCES library.card_topics (id), 
	FOREIGN KEY(window_id) REFERENCES library.windows (id)
);
CREATE INDEX IF NOT EXISTS ix_cards_quarter ON library.cards (quarter);
CREATE INDEX IF NOT EXISTS ix_cards_grade_quarter ON library.cards (grade, quarter);
CREATE INDEX IF NOT EXISTS ix_cards_author_id ON library.cards (author_id);
CREATE INDEX IF NOT EXISTS ix_cards_author_created ON library.cards (author_id, created_at);
CREATE INDEX IF NOT EXISTS ix_cards_grade ON library.cards (grade);
CREATE INDEX IF NOT EXISTS ix_cards_created_at ON library.cards (created_at);
CREATE INDEX IF NOT EXISTS ix_cards_id ON library.cards (id);
CREATE INDEX IF NOT EXISTS ix_cards_level ON library.cards (level);
-- chat_messages
CREATE TABLE IF NOT EXISTS library.chat_messages (
	id SERIAL NOT NULL, 
	conversation_id INTEGER NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	content TEXT NOT NULL, 
	input_tokens INTEGER, 
	output_tokens INTEGER, 
	total_tokens INTEGER, 
	extra_data JSON, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(conversation_id) REFERENCES library.chat_conversations (id) ON DELETE CASCADE
);
-- presentation_drafts
CREATE TABLE IF NOT EXISTS library.presentation_drafts (
	presentation_id INTEGER NOT NULL, 
	template_id INTEGER, 
	subject VARCHAR(200), 
	grade VARCHAR(50), 
	data JSON NOT NULL, 
	source_path VARCHAR(500), 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (presentation_id), 
	FOREIGN KEY(presentation_id) REFERENCES library.presentations (id) ON DELETE CASCADE, 
	FOREIGN KEY(template_id) REFERENCES library.presentation_templates (id) ON DELETE SET NULL
);
-- presentation_sessions
CREATE TABLE IF NOT EXISTS library.presentation_sessions (
	id SERIAL NOT NULL, 
	presentation_id INTEGER NOT NULL, 
	owner_id INTEGER NOT NULL, 
	show_code VARCHAR(40) NOT NULL, 
	pairing_token VARCHAR(64) NOT NULL, 
	controller_key_hashes JSON NOT NULL, 
	current_slide INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	ended_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(presentation_id) REFERENCES library.presentations (id) ON DELETE CASCADE, 
	FOREIGN KEY(owner_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_presentation_sessions_presentation_id ON library.presentation_sessions (presentation_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_presentation_sessions_show_code ON library.presentation_sessions (show_code);
CREATE INDEX IF NOT EXISTS ix_presentation_sessions_owner_id ON library.presentation_sessions (owner_id);
-- qmj_files
CREATE TABLE IF NOT EXISTS library.qmj_files (
	id SERIAL NOT NULL, 
	file VARCHAR(500) NOT NULL, 
	file_size INTEGER, 
	file_type VARCHAR(10), 
	qmj_id INTEGER NOT NULL, 
	uploaded_by_id INTEGER, 
	uploaded_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(qmj_id) REFERENCES library.qmj (id) ON DELETE CASCADE, 
	FOREIGN KEY(uploaded_by_id) REFERENCES public.users (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_qmj_files_qmj_id ON library.qmj_files (qmj_id);
CREATE INDEX IF NOT EXISTS ix_qmj_files_id ON library.qmj_files (id);
-- qmj_institution_types
CREATE TABLE IF NOT EXISTS library.qmj_institution_types (
	qmj_id INTEGER, 
	institution_type_id INTEGER, 
	FOREIGN KEY(qmj_id) REFERENCES library.qmj (id) ON DELETE CASCADE, 
	FOREIGN KEY(institution_type_id) REFERENCES library.institution_types (id) ON DELETE CASCADE
);
-- qmj_subjects
CREATE TABLE IF NOT EXISTS library.qmj_subjects (
	qmj_id INTEGER, 
	subject_id INTEGER, 
	FOREIGN KEY(qmj_id) REFERENCES library.qmj (id) ON DELETE CASCADE, 
	FOREIGN KEY(subject_id) REFERENCES library.subjects (id) ON DELETE CASCADE
);
-- questions
CREATE TABLE IF NOT EXISTS library.questions (
	id SERIAL NOT NULL, 
	test_id INTEGER NOT NULL, 
	text TEXT NOT NULL, 
	photo VARCHAR(500), 
	video VARCHAR(500), 
	"order" INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(test_id) REFERENCES library.tests (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_questions_test_id ON library.questions (test_id);
CREATE INDEX IF NOT EXISTS ix_questions_id ON library.questions (id);
-- subject_window
CREATE TABLE IF NOT EXISTS library.subject_window (
	subject_id INTEGER, 
	window_id INTEGER, 
	FOREIGN KEY(subject_id) REFERENCES library.subjects (id) ON DELETE CASCADE, 
	FOREIGN KEY(window_id) REFERENCES library.windows (id) ON DELETE CASCADE
);
-- test_links
CREATE TABLE IF NOT EXISTS library.test_links (
	id SERIAL NOT NULL, 
	test_id INTEGER NOT NULL, 
	unique_hash VARCHAR(100) NOT NULL, 
	group_name VARCHAR(200), 
	is_active BOOLEAN NOT NULL, 
	max_attempts INTEGER, 
	expires_at TIMESTAMP WITHOUT TIME ZONE, 
	attempts_count INTEGER NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(test_id) REFERENCES library.tests (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_test_links_test_id ON library.test_links (test_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_test_links_unique_hash ON library.test_links (unique_hash);
CREATE INDEX IF NOT EXISTS ix_test_links_id ON library.test_links (id);
CREATE INDEX IF NOT EXISTS ix_test_links_created_at ON library.test_links (created_at);
-- test_results
CREATE TABLE IF NOT EXISTS library.test_results (
	id SERIAL NOT NULL, 
	test_id INTEGER NOT NULL, 
	student_name VARCHAR(200) NOT NULL, 
	group_name VARCHAR(200), 
	correct_answers INTEGER NOT NULL, 
	total_questions INTEGER NOT NULL, 
	percentage FLOAT NOT NULL, 
	warning_count INTEGER NOT NULL, 
	attempt_count INTEGER NOT NULL, 
	started_at TIMESTAMP WITHOUT TIME ZONE, 
	completed_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(test_id) REFERENCES library.tests (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_test_results_id ON library.test_results (id);
CREATE INDEX IF NOT EXISTS ix_test_results_completed_at ON library.test_results (completed_at);
CREATE INDEX IF NOT EXISTS ix_test_results_test_id ON library.test_results (test_id);
-- answers
CREATE TABLE IF NOT EXISTS library.answers (
	id SERIAL NOT NULL, 
	question_id INTEGER NOT NULL, 
	text VARCHAR(500) NOT NULL, 
	is_correct BOOLEAN NOT NULL, 
	"order" INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(question_id) REFERENCES library.questions (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_answers_id ON library.answers (id);
CREATE INDEX IF NOT EXISTS ix_answers_question_id ON library.answers (question_id);
-- card_favorites
CREATE TABLE IF NOT EXISTS library.card_favorites (
	user_id INTEGER, 
	card_id INTEGER, 
	FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 
	FOREIGN KEY(card_id) REFERENCES library.cards (id) ON DELETE CASCADE
);
-- card_institution_type
CREATE TABLE IF NOT EXISTS library.card_institution_type (
	card_id INTEGER, 
	institution_type_id INTEGER, 
	FOREIGN KEY(card_id) REFERENCES library.cards (id) ON DELETE CASCADE, 
	FOREIGN KEY(institution_type_id) REFERENCES library.institution_types (id) ON DELETE CASCADE
);
-- card_issues
CREATE TABLE IF NOT EXISTS library.card_issues (
	card_id INTEGER NOT NULL, 
	issue VARCHAR(32) NOT NULL, 
	detail VARCHAR(500), 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (card_id), 
	FOREIGN KEY(card_id) REFERENCES library.cards (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_card_issues_issue ON library.card_issues (issue);
-- card_platform_subject
CREATE TABLE IF NOT EXISTS library.card_platform_subject (
	card_id INTEGER NOT NULL, 
	slug VARCHAR(50) NOT NULL, 
	section VARCHAR(30), 
	PRIMARY KEY (card_id, slug), 
	FOREIGN KEY(card_id) REFERENCES library.cards (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_card_platform_subject_slug ON library.card_platform_subject (slug);
-- card_subject
CREATE TABLE IF NOT EXISTS library.card_subject (
	card_id INTEGER, 
	subject_id INTEGER, 
	FOREIGN KEY(card_id) REFERENCES library.cards (id) ON DELETE CASCADE, 
	FOREIGN KEY(subject_id) REFERENCES library.subjects (id) ON DELETE CASCADE
);
