FROM php:8.2-apache

# Install system dependencies, Python, and Git
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    git \
    unzip \
    libzip-dev \
    libpq-dev \
    && docker-php-ext-install pdo pdo_mysql zip

# Enable Apache modules
RUN a2enmod rewrite

# Set working directory
WORKDIR /var/www/html

# Copy project files into the container
COPY . /var/www/html/

# Set proper permissions for web server
RUN chown -R www-data:www-data /var/www/html

# Expose port 80
EXPOSE 80