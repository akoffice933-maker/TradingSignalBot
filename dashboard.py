from http.server import HTTPServer, SimpleHTTPRequestHandler  
import json  
  
class Handler(SimpleHTTPRequestHandler):  
    def do_GET(self):  
        if self.path == '/api/stats':  
            self.send_response(200)  
            self.send_header('Content-type', 'application/json')  
            self.end_headers()  
            self.wfile.write(json.dumps({'status': 'running', 'bot': 'active'}).encode())  
        else:  
            self.send_response(200)  
            self.send_header('Content-type', 'text/html')  
            self.end_headers()  
            html = '''html !DOCTYPE html html head title Bot Dashboard title head body h1 TradingSignalBot h1 p Status: Running p body html'''  
