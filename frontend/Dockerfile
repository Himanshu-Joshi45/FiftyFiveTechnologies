FROM nginx:alpine AS base

RUN addgroup -g 1001 -S nginxuser && \
    adduser -S nginxuser -u 1001 && \
    touch /var/run/nginx.pid && \
    chown -R nginxuser:nginxuser /var/run/nginx.pid && \
    chown -R nginxuser:nginxuser /var/cache/nginx && \
    chown -R nginxuser:nginxuser /etc/nginx

FROM base AS final

COPY --chown=nginxuser:nginxuser index.html /usr/share/nginx/html/
COPY --chown=nginxuser:nginxuser nginx.conf.template /etc/nginx/nginx.conf.template

RUN chown -R nginxuser:nginxuser /usr/share/nginx/html

USER nginxuser

EXPOSE 80

CMD ["/bin/sh", "-c", "envsubst '${BACKEND_URL}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf && exec nginx -g 'daemon off;'"]
