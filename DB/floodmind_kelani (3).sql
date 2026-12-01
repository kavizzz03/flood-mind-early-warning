-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Aug 19, 2026 at 06:55 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `floodmind kelani`
--

-- --------------------------------------------------------

--
-- Table structure for table `administrative_zones`
--

CREATE TABLE `administrative_zones` (
  `id` int(11) NOT NULL,
  `district` varchar(100) NOT NULL,
  `local_authority` varchar(100) NOT NULL,
  `gn_zone` varchar(100) NOT NULL,
  `station_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `administrative_zones`
--

INSERT INTO `administrative_zones` (`id`, `district`, `local_authority`, `gn_zone`, `station_id`) VALUES
(1, 'Colombo', 'Colombo Municipal Council', 'Grandpass North (61)', 1),
(2, 'Colombo', 'Colombo Municipal Council', 'Bloemendhal (63)', 1),
(3, 'Colombo', 'Colombo Municipal Council', 'Orugodawatta (64)', 1),
(4, 'Colombo', 'Colombo Municipal Council', 'Madiwela', 1),
(5, 'Colombo', 'Colombo Municipal Council', 'Mattakkuliya', 1),
(6, 'Colombo', 'Kolonnawa Urban Council', 'Sedawatta (104)', 1),
(7, 'Colombo', 'Kolonnawa Urban Council', 'Wellampitiya (105)', 1),
(8, 'Colombo', 'Kolonnawa Urban Council', 'Megoda Kolonnawa (105A)', 1),
(9, 'Colombo', 'Kolonnawa Urban Council', 'Kotikawatta (106)', 1),
(10, 'Colombo', 'Kolonnawa Urban Council', 'Kohilawatta (106A)', 1),
(11, 'Colombo', 'Kolonnawa Urban Council', 'Mulleriyawa North (107)', 1),
(12, 'Colombo', 'Kolonnawa Urban Council', 'Ambatale (104B)', 1),
(13, 'Gampaha', 'Kelaniya Pradeshiya Sabha', 'Peliyagoda Gangabada (110)', 1),
(14, 'Gampaha', 'Kelaniya Pradeshiya Sabha', 'Kelaniya GN (112)', 1),
(15, 'Gampaha', 'Kelaniya Pradeshiya Sabha', 'Sinharamulla (113)', 1),
(16, 'Gampaha', 'Kelaniya Pradeshiya Sabha', 'Waragoda (114)', 1),
(17, 'Gampaha', 'Kelaniya Pradeshiya Sabha', 'Dippitigoda (115)', 1),
(18, 'Gampaha', 'Wattala Pradeshiya Sabha', 'Enduramulla (120)', 1),
(19, 'Gampaha', 'Wattala Pradeshiya Sabha', 'Elakanda (122)', 1),
(20, 'Gampaha', 'Biyagama Pradeshiya Sabha', 'Biyagama North', 2),
(21, 'Gampaha', 'Biyagama Pradeshiya Sabha', 'Mabima', 2),
(22, 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Hanwella North (450)', 2),
(23, 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Hanwella South (451)', 2),
(24, 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Daluaggala (452)', 2),
(25, 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Puswella (453)', 2),
(26, 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Kosgama (448)', 2),
(27, 'Colombo', 'Kaduwela Municipal Council', 'Ranala (462)', 2),
(28, 'Colombo', 'Kaduwela Municipal Council', 'Nawagamuwa (464)', 2),
(29, 'Colombo', 'Kaduwela Municipal Council', 'Kaduwela Ihala (460)', 2),
(30, 'Colombo', 'Kaduwela Municipal Council', 'Welivita (461)', 2),
(31, 'Colombo', 'Kaduwela Municipal Council', 'Bomiriya (463)', 2),
(32, 'Colombo', 'Homagama Pradeshiya Sabha', 'Habarakada (470)', 2),
(33, 'Kegalle', 'Seethawaka Pradeshiya Sabha', 'Thalduwa (430)', 3),
(34, 'Kegalle', 'Seethawaka Pradeshiya Sabha', 'Ukwatta (432)', 3),
(35, 'Kegalle', 'Seethawaka Pradeshiya Sabha', 'Avissawella Town (435)', 3),
(36, 'Kegalle', 'Seethawaka Pradeshiya Sabha', 'Avissawella Commercial Center (435A)', 3),
(37, 'Kegalle', 'Seethawaka Pradeshiya Sabha', 'Puwakpitiya (437)', 3),
(38, 'Kegalle', 'Dehiowita Pradeshiya Sabha', 'Dehiowita GN (120)', 3),
(39, 'Kegalle', 'Dehiowita Pradeshiya Sabha', 'Algama (122)', 3),
(40, 'Kegalle', 'Dehiowita Pradeshiya Sabha', 'Karandana (115)', 3),
(41, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Kithulgala GN (310)', 4),
(42, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Malalpola (312)', 4),
(43, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Halgolla (305)', 4),
(44, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Mahabage (314)', 4),
(45, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Dagampitiya (315)', 4),
(46, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Kitulwala (306)', 4),
(47, 'Kegalle', 'Galigamuwa Pradeshiya Sabha', 'Holombuwa GN (205)', 5),
(48, 'Kegalle', 'Galigamuwa Pradeshiya Sabha', 'Mahabage margins (214)', 5),
(49, 'Kegalle', 'Ruwanwella Pradeshiya Sabha', 'Morawaka (212)', 5),
(50, 'Kegalle', 'Ruwanwella Pradeshiya Sabha', 'Kehelwatugoda (210)', 5),
(51, 'Kegalle', 'Ruwanwella Pradeshiya Sabha', 'Kotiyakumbura (208)', 5),
(52, 'Gampaha', 'Dompe Pradeshiya Sabha', 'Mapitigama (442)', 5),
(53, 'Gampaha', 'Dompe Pradeshiya Sabha', 'Malwana (440)', 5),
(54, 'Gampaha', 'Dompe Pradeshiya Sabha', 'Wehragolla (441)', 5),
(55, 'Kegalle', 'Deraniyagala Pradeshiya Sabha', 'Udapola (225)', 6),
(56, 'Kegalle', 'Deraniyagala Pradeshiya Sabha', 'Noori (227)', 6),
(57, 'Kegalle', 'Deraniyagala Pradeshiya Sabha', 'Deraniyagala Town (220)', 6),
(58, 'Kegalle', 'Deraniyagala Pradeshiya Sabha', 'Anhettigama (222)', 6),
(59, 'Kegalle', 'Deraniyagala Pradeshiya Sabha', 'Basnagala (224)', 6),
(60, 'Kegalle', 'Dehiowita Pradeshiya Sabha', 'Pallewela (230)', 6),
(61, 'Kegalle', 'Dehiowita Pradeshiya Sabha', 'Sitawaka boundary lines (232)', 6),
(62, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Castlereigh catchment lines (115)', 7),
(63, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Norwood GN (110)', 7),
(64, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Norwood Bazaar (110A)', 7),
(65, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Tientsin (112)', 7),
(66, 'Nuwara Eliya', 'Ambagamuwa Pradeshiya Sabha', 'Venture (114)', 7),
(67, 'Nuwara Eliya', 'Nuwara Eliya Pradeshiya Sabha', 'Stockholm (116)', 7);

-- --------------------------------------------------------

--
-- Table structure for table `admins`
--

CREATE TABLE `admins` (
  `id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `full_name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `admins`
--

INSERT INTO `admins` (`id`, `username`, `password_hash`, `full_name`, `email`, `created_at`) VALUES
(1, 'admin', '$2y$10$snQUFA2d9d29EqZSzsYaRuBYuT6tSl5Hs3L6KMOqGj.lwdQ5O9Y6q', 'System Administrator', 'admin@floodmind.local', '2026-08-19 16:50:56');

-- --------------------------------------------------------

--
-- Table structure for table `flood_predictions`
--

CREATE TABLE `flood_predictions` (
  `id` bigint(20) NOT NULL,
  `station_id` int(11) NOT NULL,
  `prediction_made_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `target_date` date NOT NULL,
  `predicted_water_level` decimal(5,2) NOT NULL,
  `predicted_rainfall_mm` decimal(5,1) NOT NULL,
  `actual_water_level` decimal(5,2) DEFAULT NULL,
  `actual_rainfall_mm` decimal(5,1) DEFAULT NULL,
  `is_validated` tinyint(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `future_predictions`
--

CREATE TABLE `future_predictions` (
  `id` bigint(20) NOT NULL,
  `station_id` int(11) NOT NULL,
  `prediction_date` date NOT NULL,
  `prediction_day` int(11) NOT NULL,
  `predicted_water_level` decimal(6,2) NOT NULL,
  `predicted_rainfall` decimal(6,2) DEFAULT NULL,
  `flood_status` varchar(30) DEFAULT NULL,
  `model_name` varchar(50) DEFAULT 'XGBoost',
  `generated_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `future_predictions`
--

INSERT INTO `future_predictions` (`id`, `station_id`, `prediction_date`, `prediction_day`, `predicted_water_level`, `predicted_rainfall`, `flood_status`, `model_name`, `generated_at`) VALUES
(1, 1, '2026-08-20', 1, 5.57, 15.77, 'Major Flood', 'XGBoost', '2026-08-19 22:15:15'),
(2, 1, '2026-08-21', 2, 5.73, 10.83, 'Major Flood', 'XGBoost', '2026-08-19 22:15:15'),
(3, 1, '2026-08-22', 3, 5.67, 1.71, 'Major Flood', 'XGBoost', '2026-08-19 22:15:15'),
(4, 1, '2026-08-23', 4, 5.79, 5.15, 'Major Flood', 'XGBoost', '2026-08-19 22:15:15'),
(5, 2, '2026-08-20', 1, 1.09, 13.87, 'Normal', 'XGBoost', '2026-08-19 22:15:23'),
(6, 2, '2026-08-21', 2, 1.01, 8.55, 'Normal', 'XGBoost', '2026-08-19 22:15:23'),
(7, 2, '2026-08-22', 3, 0.62, 1.71, 'Normal', 'XGBoost', '2026-08-19 22:15:23'),
(8, 2, '2026-08-23', 4, 0.77, 5.45, 'Normal', 'XGBoost', '2026-08-19 22:15:24'),
(9, 3, '2026-08-20', 1, 4.64, 14.19, 'Normal', 'XGBoost', '2026-08-19 22:15:27'),
(10, 3, '2026-08-21', 2, 5.16, 7.87, 'Normal', 'XGBoost', '2026-08-19 22:15:27'),
(11, 3, '2026-08-22', 3, 4.55, 1.78, 'Normal', 'XGBoost', '2026-08-19 22:15:28'),
(12, 3, '2026-08-23', 4, 6.26, 5.61, 'Normal', 'XGBoost', '2026-08-19 22:15:28'),
(13, 4, '2026-08-20', 1, 0.59, 11.85, 'Normal', 'XGBoost', '2026-08-19 22:15:33'),
(14, 4, '2026-08-21', 2, 0.94, 8.27, 'Normal', 'XGBoost', '2026-08-19 22:15:33'),
(15, 4, '2026-08-22', 3, 2.05, 1.73, 'Normal', 'XGBoost', '2026-08-19 22:15:33'),
(16, 4, '2026-08-23', 4, 0.73, 6.32, 'Normal', 'XGBoost', '2026-08-19 22:15:33'),
(17, 5, '2026-08-20', 1, 0.50, 6.47, 'Normal', 'XGBoost', '2026-08-19 22:15:35'),
(18, 1, '2026-08-20', 1, 5.16, 15.77, 'Major Flood', 'XGBoost', '2026-08-19 22:22:40'),
(19, 1, '2026-08-21', 2, 5.47, 10.83, 'Major Flood', 'XGBoost', '2026-08-19 22:22:40'),
(20, 1, '2026-08-22', 3, 5.36, 1.71, 'Major Flood', 'XGBoost', '2026-08-19 22:22:40'),
(21, 1, '2026-08-23', 4, 5.54, 5.15, 'Major Flood', 'XGBoost', '2026-08-19 22:22:40'),
(22, 1, '2026-08-20', 1, 5.16, 15.77, 'Major Flood', 'XGBoost', '2026-08-19 22:22:45'),
(23, 1, '2026-08-21', 2, 5.47, 10.83, 'Major Flood', 'XGBoost', '2026-08-19 22:22:45'),
(24, 1, '2026-08-22', 3, 5.36, 1.71, 'Major Flood', 'XGBoost', '2026-08-19 22:22:45'),
(25, 1, '2026-08-23', 4, 5.54, 5.15, 'Major Flood', 'XGBoost', '2026-08-19 22:22:45'),
(26, 2, '2026-08-20', 1, 1.09, 13.87, 'Normal', 'XGBoost', '2026-08-19 22:22:47'),
(27, 2, '2026-08-21', 2, 1.01, 8.55, 'Normal', 'XGBoost', '2026-08-19 22:22:47'),
(28, 2, '2026-08-22', 3, 0.62, 1.71, 'Normal', 'XGBoost', '2026-08-19 22:22:47'),
(29, 2, '2026-08-23', 4, 0.77, 5.45, 'Normal', 'XGBoost', '2026-08-19 22:22:47'),
(30, 3, '2026-08-20', 1, 5.54, 14.19, 'Normal', 'XGBoost', '2026-08-19 22:22:49'),
(31, 3, '2026-08-21', 2, 6.80, 7.87, 'Normal', 'XGBoost', '2026-08-19 22:22:49'),
(32, 3, '2026-08-22', 3, 6.39, 1.78, 'Normal', 'XGBoost', '2026-08-19 22:22:49'),
(33, 3, '2026-08-23', 4, 8.03, 5.61, 'Normal', 'XGBoost', '2026-08-19 22:22:49'),
(34, 2, '2026-08-20', 1, 1.09, 13.87, 'Normal', 'XGBoost', '2026-08-19 22:22:50'),
(35, 2, '2026-08-21', 2, 1.01, 8.55, 'Normal', 'XGBoost', '2026-08-19 22:22:50'),
(36, 2, '2026-08-22', 3, 0.62, 1.71, 'Normal', 'XGBoost', '2026-08-19 22:22:50'),
(37, 2, '2026-08-23', 4, 0.77, 5.45, 'Normal', 'XGBoost', '2026-08-19 22:22:50'),
(38, 3, '2026-08-20', 1, 5.54, 14.19, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(39, 3, '2026-08-21', 2, 6.80, 7.87, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(40, 3, '2026-08-22', 3, 6.39, 1.78, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(41, 3, '2026-08-23', 4, 8.03, 5.61, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(42, 4, '2026-08-20', 1, 0.59, 11.85, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(43, 4, '2026-08-21', 2, 0.94, 8.27, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(44, 4, '2026-08-22', 3, 2.05, 1.73, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(45, 4, '2026-08-23', 4, 0.73, 6.32, 'Normal', 'XGBoost', '2026-08-19 22:22:52'),
(46, 5, '2026-08-20', 1, 0.50, 6.47, 'Normal', 'XGBoost', '2026-08-19 22:22:53'),
(47, 5, '2026-08-21', 2, 0.45, 4.49, 'Normal', 'XGBoost', '2026-08-19 22:22:53'),
(48, 5, '2026-08-22', 3, 0.90, 1.11, 'Normal', 'XGBoost', '2026-08-19 22:22:53'),
(49, 5, '2026-08-23', 4, 0.41, 3.43, 'Normal', 'XGBoost', '2026-08-19 22:22:53'),
(50, 4, '2026-08-20', 1, 0.59, 11.85, 'Normal', 'XGBoost', '2026-08-19 22:22:54'),
(51, 4, '2026-08-21', 2, 0.94, 8.27, 'Normal', 'XGBoost', '2026-08-19 22:22:54'),
(52, 4, '2026-08-22', 3, 2.05, 1.73, 'Normal', 'XGBoost', '2026-08-19 22:22:54'),
(53, 4, '2026-08-23', 4, 0.73, 6.32, 'Normal', 'XGBoost', '2026-08-19 22:22:54'),
(54, 6, '2026-08-20', 1, 1.10, 12.41, 'Normal', 'XGBoost', '2026-08-19 22:22:55'),
(55, 6, '2026-08-21', 2, 1.22, 8.06, 'Normal', 'XGBoost', '2026-08-19 22:22:55'),
(56, 6, '2026-08-22', 3, 1.18, 1.54, 'Normal', 'XGBoost', '2026-08-19 22:22:55'),
(57, 6, '2026-08-23', 4, 0.82, 5.10, 'Normal', 'XGBoost', '2026-08-19 22:22:55'),
(58, 5, '2026-08-20', 1, 0.50, 6.47, 'Normal', 'XGBoost', '2026-08-19 22:22:56'),
(59, 5, '2026-08-21', 2, 0.45, 4.49, 'Normal', 'XGBoost', '2026-08-19 22:22:56'),
(60, 5, '2026-08-22', 3, 0.90, 1.11, 'Normal', 'XGBoost', '2026-08-19 22:22:56'),
(61, 5, '2026-08-23', 4, 0.41, 3.43, 'Normal', 'XGBoost', '2026-08-19 22:22:56'),
(62, 6, '2026-08-20', 1, 1.10, 12.41, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(63, 7, '2026-08-20', 1, 0.67, 13.18, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(64, 6, '2026-08-21', 2, 1.22, 8.06, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(65, 7, '2026-08-21', 2, 0.90, 10.98, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(66, 6, '2026-08-22', 3, 1.18, 1.54, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(67, 7, '2026-08-22', 3, 0.60, 2.10, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(68, 6, '2026-08-23', 4, 0.82, 5.10, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(69, 7, '2026-08-23', 4, 0.97, 7.44, 'Normal', 'XGBoost', '2026-08-19 22:22:59'),
(70, 7, '2026-08-20', 1, 0.67, 13.18, 'Normal', 'XGBoost', '2026-08-19 22:23:01'),
(71, 7, '2026-08-21', 2, 0.90, 10.98, 'Normal', 'XGBoost', '2026-08-19 22:23:01'),
(72, 7, '2026-08-22', 3, 0.60, 2.10, 'Normal', 'XGBoost', '2026-08-19 22:23:01'),
(73, 7, '2026-08-23', 4, 0.97, 7.44, 'Normal', 'XGBoost', '2026-08-19 22:23:01'),
(74, 1, '2026-08-20', 1, 5.32, 15.77, 'Major Flood', 'XGBoost', '2026-08-19 22:24:39'),
(75, 1, '2026-08-21', 2, 5.18, 10.83, 'Major Flood', 'XGBoost', '2026-08-19 22:24:39'),
(76, 1, '2026-08-22', 3, 5.29, 1.71, 'Major Flood', 'XGBoost', '2026-08-19 22:24:39'),
(77, 1, '2026-08-23', 4, 5.24, 5.15, 'Major Flood', 'XGBoost', '2026-08-19 22:24:39'),
(78, 2, '2026-08-20', 1, 1.09, 13.87, 'Normal', 'XGBoost', '2026-08-19 22:24:43'),
(79, 2, '2026-08-21', 2, 1.01, 8.55, 'Normal', 'XGBoost', '2026-08-19 22:24:43'),
(80, 2, '2026-08-22', 3, 0.62, 1.71, 'Normal', 'XGBoost', '2026-08-19 22:24:43'),
(81, 2, '2026-08-23', 4, 0.77, 5.45, 'Normal', 'XGBoost', '2026-08-19 22:24:43'),
(82, 3, '2026-08-20', 1, 6.09, 14.19, 'Normal', 'XGBoost', '2026-08-19 22:24:44'),
(83, 3, '2026-08-21', 2, 6.73, 7.87, 'Normal', 'XGBoost', '2026-08-19 22:24:44'),
(84, 3, '2026-08-22', 3, 6.51, 1.78, 'Normal', 'XGBoost', '2026-08-19 22:24:44'),
(85, 3, '2026-08-23', 4, 8.04, 5.61, 'Normal', 'XGBoost', '2026-08-19 22:24:44'),
(86, 4, '2026-08-20', 1, 0.59, 11.85, 'Normal', 'XGBoost', '2026-08-19 22:24:46'),
(87, 4, '2026-08-21', 2, 0.94, 8.27, 'Normal', 'XGBoost', '2026-08-19 22:24:46'),
(88, 4, '2026-08-22', 3, 2.05, 1.73, 'Normal', 'XGBoost', '2026-08-19 22:24:46'),
(89, 4, '2026-08-23', 4, 0.73, 6.32, 'Normal', 'XGBoost', '2026-08-19 22:24:46'),
(90, 5, '2026-08-20', 1, 0.50, 6.47, 'Normal', 'XGBoost', '2026-08-19 22:24:48'),
(91, 5, '2026-08-21', 2, 0.45, 4.49, 'Normal', 'XGBoost', '2026-08-19 22:24:48'),
(92, 5, '2026-08-22', 3, 0.90, 1.11, 'Normal', 'XGBoost', '2026-08-19 22:24:48'),
(93, 5, '2026-08-23', 4, 0.41, 3.43, 'Normal', 'XGBoost', '2026-08-19 22:24:48'),
(94, 6, '2026-08-20', 1, 1.10, 12.41, 'Normal', 'XGBoost', '2026-08-19 22:24:50'),
(95, 6, '2026-08-21', 2, 1.22, 8.06, 'Normal', 'XGBoost', '2026-08-19 22:24:51'),
(96, 6, '2026-08-22', 3, 1.18, 1.54, 'Normal', 'XGBoost', '2026-08-19 22:24:51'),
(97, 6, '2026-08-23', 4, 0.82, 5.10, 'Normal', 'XGBoost', '2026-08-19 22:24:51'),
(98, 7, '2026-08-20', 1, 0.67, 13.18, 'Normal', 'XGBoost', '2026-08-19 22:24:54'),
(99, 7, '2026-08-21', 2, 0.90, 10.98, 'Normal', 'XGBoost', '2026-08-19 22:24:54'),
(100, 7, '2026-08-22', 3, 0.60, 2.10, 'Normal', 'XGBoost', '2026-08-19 22:24:54'),
(101, 7, '2026-08-23', 4, 0.97, 7.44, 'Normal', 'XGBoost', '2026-08-19 22:24:54');

-- --------------------------------------------------------

--
-- Table structure for table `impact_zones`
--

CREATE TABLE `impact_zones` (
  `id` int(11) NOT NULL,
  `threshold_id` int(11) NOT NULL,
  `ds_divisions` varchar(255) NOT NULL,
  `gn_divisions` text NOT NULL,
  `specific_neighborhoods` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `predictions`
--

CREATE TABLE `predictions` (
  `id` int(11) NOT NULL,
  `station_id` int(11) NOT NULL,
  `target_date` date NOT NULL,
  `prediction_day` int(11) NOT NULL,
  `predicted_level` decimal(6,2) NOT NULL,
  `predicted_rain` decimal(6,2) DEFAULT NULL,
  `predicted_status` varchar(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `scheduled_jobs`
--

CREATE TABLE `scheduled_jobs` (
  `id` int(11) NOT NULL,
  `station_ids` varchar(255) NOT NULL,
  `target_execution` datetime NOT NULL,
  `is_executed` tinyint(1) DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `stations`
--

CREATE TABLE `stations` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `latitude` decimal(10,7) NOT NULL,
  `longitude` decimal(10,7) NOT NULL,
  `minor_flood_m` decimal(5,2) NOT NULL,
  `major_flood_m` decimal(5,2) NOT NULL,
  `critical_flood_m` decimal(5,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `stations`
--

INSERT INTO `stations` (`id`, `name`, `latitude`, `longitude`, `minor_flood_m`, `major_flood_m`, `critical_flood_m`) VALUES
(1, 'Station 1 - Nagalagam Street', 6.9634000, 79.8732000, 4.00, 5.00, 7.00),
(2, 'Station 2 - Hanwella', 6.9032000, 80.0815000, 7.00, 8.00, 10.00),
(3, 'Station 3 - Glencourse', 6.9754000, 80.1947000, 15.00, 16.50, 19.00),
(4, 'Station 4 - Kithulgala', 6.9922000, 80.4181000, 3.00, 4.50, 6.00),
(5, 'Station 5 - Holombuwa', 7.1856000, 80.2520000, 3.30, 5.00, 7.00),
(6, 'Station 6 - Deraniyagala', 6.9238000, 80.3375000, 4.80, 6.00, 9.00),
(7, 'Station 7 - Norwood', 6.8378000, 80.6133000, 1.50, 3.00, 4.50);

-- --------------------------------------------------------

--
-- Table structure for table `station_thresholds`
--

CREATE TABLE `station_thresholds` (
  `id` int(11) NOT NULL,
  `station_id` int(11) NOT NULL,
  `severity_level` varchar(20) NOT NULL,
  `threshold_value` decimal(5,2) NOT NULL,
  `infrastructure_support` text DEFAULT NULL,
  `data_source` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_subscribers`
--

CREATE TABLE `user_subscribers` (
  `phone_number` varchar(12) NOT NULL COMMENT 'Primary Key: Formatted strictly as 947XXXXXXXX',
  `password_hash` varchar(255) NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `email` varchar(150) NOT NULL,
  `address` text NOT NULL,
  `district` varchar(100) NOT NULL,
  `local_authority` varchar(100) NOT NULL,
  `gn_zone` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_subscribers`
--

INSERT INTO `user_subscribers` (`phone_number`, `password_hash`, `full_name`, `email`, `address`, `district`, `local_authority`, `gn_zone`, `created_at`, `updated_at`) VALUES
('94740890730', '$2y$10$llJcPsmg7wBtQXt.d32nkO8Fobn8AHrApkSMOCQ7tFyDUAV3nwN9e', 'Kavindu Bogahawatte', 'kavizzn@gmail.com', '12/D/2, High Level Road, Thunnana, Hanwella', 'Colombo', 'Seethawaka Pradeshiya Sabha', 'Hanwella North (450)', '2026-08-19 16:46:24', '2026-08-19 16:46:24');

-- --------------------------------------------------------

--
-- Table structure for table `water_level_logs`
--

CREATE TABLE `water_level_logs` (
  `id` bigint(20) NOT NULL,
  `station_id` int(11) NOT NULL,
  `raw_sensor_cm` decimal(6,2) NOT NULL,
  `scaled_depth_meters` decimal(6,2) NOT NULL,
  `alert_status` varchar(30) NOT NULL,
  `temperature` decimal(4,1) DEFAULT NULL,
  `humidity` int(11) DEFAULT NULL,
  `rainfall` decimal(5,2) DEFAULT NULL,
  `recorded_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `water_level_logs`
--

INSERT INTO `water_level_logs` (`id`, `station_id`, `raw_sensor_cm`, `scaled_depth_meters`, `alert_status`, `temperature`, `humidity`, `rainfall`, `recorded_at`) VALUES
(1, 1, 6.72, 6.72, 'MAJOR FLOOD', 26.0, 85, 0.00, '2026-08-19 22:14:20'),
(2, 2, 0.00, 0.00, 'NORMAL', 23.8, 98, 0.40, '2026-08-19 22:14:23'),
(3, 3, 3.52, 3.52, 'NORMAL', 23.9, 97, 0.10, '2026-08-19 22:14:25'),
(4, 4, -1.00, 0.00, 'NORMAL', 24.0, 98, 0.10, '2026-08-19 22:14:26'),
(5, 5, -1.00, 0.00, 'NORMAL', 24.0, 93, 0.10, '2026-08-19 22:14:28'),
(6, 6, -1.00, 0.00, 'NORMAL', 23.5, 97, 0.10, '2026-08-19 22:14:30'),
(7, 7, -1.00, 0.00, 'NORMAL', 19.2, 100, 0.20, '2026-08-19 22:14:32'),
(8, 1, 6.21, 6.21, 'MAJOR FLOOD', 25.3, 89, 0.00, '2026-08-19 22:22:21'),
(9, 2, 0.00, 0.00, 'NORMAL', 23.7, 99, 0.40, '2026-08-19 22:22:22'),
(10, 3, 5.01, 5.01, 'NORMAL', 23.9, 97, 0.10, '2026-08-19 22:22:24'),
(11, 4, -1.00, 0.00, 'NORMAL', 24.0, 97, 0.10, '2026-08-19 22:22:26'),
(12, 5, -1.00, 0.00, 'NORMAL', 23.8, 94, 0.10, '2026-08-19 22:22:29'),
(13, 6, -1.00, 0.00, 'NORMAL', 23.6, 97, 0.10, '2026-08-19 22:22:31'),
(14, 7, -1.00, 0.00, 'NORMAL', 19.2, 100, 0.20, '2026-08-19 22:22:33'),
(15, 1, 6.21, 6.21, 'MAJOR FLOOD', 25.3, 89, 0.00, '2026-08-19 22:24:16'),
(16, 2, 0.00, 0.00, 'NORMAL', 23.7, 99, 0.40, '2026-08-19 22:24:18'),
(17, 3, 4.99, 4.99, 'NORMAL', 23.9, 97, 0.10, '2026-08-19 22:24:20'),
(18, 4, -1.00, 0.00, 'NORMAL', 24.0, 97, 0.10, '2026-08-19 22:24:21'),
(19, 5, -1.00, 0.00, 'NORMAL', 23.8, 94, 0.10, '2026-08-19 22:24:24'),
(20, 6, -1.00, 0.00, 'NORMAL', 23.6, 97, 0.10, '2026-08-19 22:24:26'),
(21, 7, -1.00, 0.00, 'NORMAL', 19.2, 100, 0.20, '2026-08-19 22:24:29');

-- --------------------------------------------------------

--
-- Table structure for table `weather_forecast_logs`
--

CREATE TABLE `weather_forecast_logs` (
  `id` int(11) NOT NULL,
  `station_id` int(11) NOT NULL,
  `forecast_date` date NOT NULL,
  `expected_rainfall_mm` decimal(5,2) DEFAULT 0.00,
  `expected_temp_c` decimal(4,1) DEFAULT NULL,
  `expected_humidity` int(3) DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `administrative_zones`
--
ALTER TABLE `administrative_zones`
  ADD PRIMARY KEY (`id`),
  ADD KEY `station_id` (`station_id`);

--
-- Indexes for table `admins`
--
ALTER TABLE `admins`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `flood_predictions`
--
ALTER TABLE `flood_predictions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `station_id` (`station_id`),
  ADD KEY `idx_target_lookup` (`target_date`,`is_validated`);

--
-- Indexes for table `future_predictions`
--
ALTER TABLE `future_predictions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `station_id` (`station_id`);

--
-- Indexes for table `impact_zones`
--
ALTER TABLE `impact_zones`
  ADD PRIMARY KEY (`id`),
  ADD KEY `threshold_id` (`threshold_id`);

--
-- Indexes for table `predictions`
--
ALTER TABLE `predictions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `station_id` (`station_id`);

--
-- Indexes for table `scheduled_jobs`
--
ALTER TABLE `scheduled_jobs`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `stations`
--
ALTER TABLE `stations`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `station_thresholds`
--
ALTER TABLE `station_thresholds`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_station_severity` (`station_id`,`severity_level`);

--
-- Indexes for table `user_subscribers`
--
ALTER TABLE `user_subscribers`
  ADD PRIMARY KEY (`phone_number`),
  ADD KEY `idx_geo_targeting` (`district`,`local_authority`,`gn_zone`),
  ADD KEY `idx_location` (`district`,`local_authority`,`gn_zone`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_phone` (`phone_number`);
ALTER TABLE `user_subscribers` ADD FULLTEXT KEY `idx_search` (`full_name`,`email`,`address`);

--
-- Indexes for table `water_level_logs`
--
ALTER TABLE `water_level_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_station_recorded` (`station_id`,`recorded_at`);

--
-- Indexes for table `weather_forecast_logs`
--
ALTER TABLE `weather_forecast_logs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `idx_station_date` (`station_id`,`forecast_date`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `administrative_zones`
--
ALTER TABLE `administrative_zones`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=68;

--
-- AUTO_INCREMENT for table `admins`
--
ALTER TABLE `admins`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `flood_predictions`
--
ALTER TABLE `flood_predictions`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `future_predictions`
--
ALTER TABLE `future_predictions`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=102;

--
-- AUTO_INCREMENT for table `impact_zones`
--
ALTER TABLE `impact_zones`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `predictions`
--
ALTER TABLE `predictions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `scheduled_jobs`
--
ALTER TABLE `scheduled_jobs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `stations`
--
ALTER TABLE `stations`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `station_thresholds`
--
ALTER TABLE `station_thresholds`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `water_level_logs`
--
ALTER TABLE `water_level_logs`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

--
-- AUTO_INCREMENT for table `weather_forecast_logs`
--
ALTER TABLE `weather_forecast_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `administrative_zones`
--
ALTER TABLE `administrative_zones`
  ADD CONSTRAINT `administrative_zones_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `flood_predictions`
--
ALTER TABLE `flood_predictions`
  ADD CONSTRAINT `flood_predictions_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `future_predictions`
--
ALTER TABLE `future_predictions`
  ADD CONSTRAINT `future_predictions_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`);

--
-- Constraints for table `impact_zones`
--
ALTER TABLE `impact_zones`
  ADD CONSTRAINT `impact_zones_ibfk_1` FOREIGN KEY (`threshold_id`) REFERENCES `station_thresholds` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `predictions`
--
ALTER TABLE `predictions`
  ADD CONSTRAINT `predictions_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`);

--
-- Constraints for table `station_thresholds`
--
ALTER TABLE `station_thresholds`
  ADD CONSTRAINT `station_thresholds_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `water_level_logs`
--
ALTER TABLE `water_level_logs`
  ADD CONSTRAINT `water_level_logs_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `weather_forecast_logs`
--
ALTER TABLE `weather_forecast_logs`
  ADD CONSTRAINT `weather_forecast_logs_ibfk_1` FOREIGN KEY (`station_id`) REFERENCES `stations` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
