<?php
declare(strict_types=1);
namespace App\Controllers;
use App\Core\{Database,Request,Response,Auth};

final class AnalyticsController extends Controller {
  public function index(Request $request): void {
    $pdo=Database::connection();
    $user=Auth::user();
    if($user['role']==='staff') {
      $userId=(int)$user['id'];
      $run=static function(string $sql,array $bindings=[]) use ($pdo): array {
        $stmt=$pdo->prepare($sql);
        $stmt->execute($bindings);
        return $stmt->fetchAll();
      };
      $status=$pdo->query("SELECT status name,COUNT(*) value FROM computers WHERE status='Available' GROUP BY status")->fetchAll();
      $type=$pdo->query("SELECT type name,COUNT(*) value FROM computers WHERE status='Available' GROUP BY type")->fetchAll();
      $os=$pdo->query("SELECT os name,COUNT(*) value FROM computers WHERE status='Available' GROUP BY os")->fetchAll();
      $labs=$pdo->query("SELECT location name,COUNT(*) value FROM computers WHERE status='Available' GROUP BY location")->fetchAll();
      $daily=$run("SELECT log_date date,COUNT(*) sessions,SUM(duration_minutes) minutes FROM usage_logs WHERE created_by=? GROUP BY log_date ORDER BY log_date DESC LIMIT 30",[$userId]);
      $peak=$run("SELECT HOUR(start_time) hour,COUNT(*) sessions FROM usage_logs WHERE created_by=? GROUP BY HOUR(start_time) ORDER BY hour",[$userId]);
      $usage=$run("SELECT c.name,COUNT(u.id) sessions,SUM(COALESCE(u.duration_minutes,0)) minutes FROM computers c LEFT JOIN usage_logs u ON u.computer_id=c.id AND u.created_by=? WHERE c.status='Available' GROUP BY c.id,c.name ORDER BY sessions DESC",[$userId]);
      $reservations=$run("SELECT status,COUNT(*) count FROM reservations WHERE created_by=? GROUP BY status",[$userId]);
      $maintenance=$run("SELECT status,COUNT(*) count FROM maintenance_jobs WHERE created_by=? GROUP BY status",[$userId]);
      $incidents=$run("SELECT status,COUNT(*) count FROM incidents WHERE reported_by=? GROUP BY status",[$userId]);
      $stmt=$pdo->prepare("SELECT
        (SELECT COUNT(*) FROM computers WHERE status='Available') computers,
        (SELECT COUNT(*) FROM reservations WHERE created_by=?) reservations,
        (SELECT COUNT(*) FROM usage_logs WHERE created_by=?) sessions,
        (SELECT COUNT(*) FROM maintenance_jobs WHERE created_by=? AND status='Scheduled') scheduled_maintenance,
        (SELECT COUNT(*) FROM incidents WHERE reported_by=? AND status NOT IN ('Resolved','Closed')) open_incidents");
      $stmt->execute([$userId,$userId,$userId,$userId]);
      $totals=$stmt->fetch();
      Response::success([
        'status'=>$status,'type'=>$type,'os'=>$os,'labs'=>$labs,'daily'=>$daily,'peak'=>$peak,'usage'=>$usage,
        'reservations'=>$reservations,'maintenance'=>$maintenance,'incidents'=>$incidents,'totals'=>$totals
      ]);
    }

    $status=$pdo->query("SELECT status name,COUNT(*) value FROM computers GROUP BY status")->fetchAll();
    $type=$pdo->query("SELECT type name,COUNT(*) value FROM computers GROUP BY type")->fetchAll();
    $os=$pdo->query("SELECT os name,COUNT(*) value FROM computers GROUP BY os")->fetchAll();
    $labs=$pdo->query("SELECT location name,COUNT(*) value FROM computers GROUP BY location")->fetchAll();
    $daily=$pdo->query("SELECT log_date date,COUNT(*) sessions,SUM(duration_minutes) minutes FROM usage_logs GROUP BY log_date ORDER BY log_date DESC LIMIT 30")->fetchAll();
    $peak=$pdo->query("SELECT HOUR(start_time) hour,COUNT(*) sessions FROM usage_logs GROUP BY HOUR(start_time) ORDER BY hour")->fetchAll();
    $usage=$pdo->query("SELECT c.name,COUNT(u.id) sessions,SUM(COALESCE(u.duration_minutes,0)) minutes FROM computers c LEFT JOIN usage_logs u ON u.computer_id=c.id GROUP BY c.id,c.name ORDER BY sessions DESC")->fetchAll();
    $reservations=$pdo->query("SELECT status,COUNT(*) count FROM reservations GROUP BY status")->fetchAll();
    $maintenance=$pdo->query("SELECT status,COUNT(*) count FROM maintenance_jobs GROUP BY status")->fetchAll();
    $incidents=$pdo->query("SELECT status,COUNT(*) count FROM incidents GROUP BY status")->fetchAll();
    $totals=$pdo->query("SELECT
      (SELECT COUNT(*) FROM computers) computers,
      (SELECT COUNT(*) FROM reservations) reservations,
      (SELECT COUNT(*) FROM usage_logs) sessions,
      (SELECT COUNT(*) FROM maintenance_jobs WHERE status='Scheduled') scheduled_maintenance,
      (SELECT COUNT(*) FROM incidents WHERE status NOT IN ('Resolved','Closed')) open_incidents")->fetch();
    Response::success([
      'status'=>$status,'type'=>$type,'os'=>$os,'labs'=>$labs,'daily'=>$daily,'peak'=>$peak,'usage'=>$usage,
      'reservations'=>$reservations,'maintenance'=>$maintenance,'incidents'=>$incidents,'totals'=>$totals
    ]);
  }
}
