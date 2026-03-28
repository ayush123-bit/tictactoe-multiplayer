# Stage 1: Build
FROM node:18-alpine AS builder
WORKDIR /app
COPY package.json ./
RUN npm install --legacy-peer-deps
COPY . .
ARG REACT_APP_NAKAMA_HOST=localhost
ARG REACT_APP_NAKAMA_PORT=7350
ARG REACT_APP_NAKAMA_USE_SSL=false
ARG REACT_APP_NAKAMA_SERVER_KEY=defaultkey
ENV REACT_APP_NAKAMA_HOST=$REACT_APP_NAKAMA_HOST
ENV REACT_APP_NAKAMA_PORT=$REACT_APP_NAKAMA_PORT
ENV REACT_APP_NAKAMA_USE_SSL=$REACT_APP_NAKAMA_USE_SSL
ENV REACT_APP_NAKAMA_SERVER_KEY=$REACT_APP_NAKAMA_SERVER_KEY
RUN npm run build

# Stage 2: Serve
FROM nginx:alpine
COPY --from=builder /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
